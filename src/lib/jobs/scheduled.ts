/**
 * The Worker's cron job (wrangler.jsonc → triggers, every minute; worker.ts → scheduled):
 *
 * 1. Public clock: refreshes the cached public pages whose content changed because time passed
 *    (lib/cache/public-clock.ts) — marks their cache tags stale in the tag cache (table
 *    `revalidations`, the same rows `revalidateTag(tag, "max")` writes) and refreshes them.
 * 2. Once a day (from 03:00 Ulaanbaatar time): privacy clean-up of expired rejected
 *    applications and old rate-limit rows (lib/recruitment/retention.ts).
 *
 * Each run is recorded in the settings row `jobs` (admin → Тохиргоо shows the last runs).
 * Runs outside Next.js: no server-only / next imports here.
 */
import { and, eq, gt, isNotNull, lte, or } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { events, news, recruitmentPeriods, settings } from "@/db/schema";
import type * as schema from "@/db/schema";
import { clockChanges, MAX_WINDOW_MS } from "@/lib/cache/public-clock";
import { planRefresh, type PublicChange } from "@/lib/cache/public-sections";
import { type Fetcher, warmPublicPages } from "@/lib/cache/warm";
import { UB_OFFSET_MS } from "@/lib/dates/ub-time";
import { logger } from "@/lib/logger";
import { purgeExpiredRejected, purgeStaleRateLimits } from "@/lib/recruitment/retention";
import { JOBS_KEY, type JobsState, parseJobs } from "./state";

type Db = DrizzleD1Database<typeof schema>;

/** Same lifetime as Next's "max" profile writes (365 days). */
const TAG_EXPIRE_MS = 365 * 86_400_000;
/** First run (or a lost state): look this far back. */
const FIRST_WINDOW_MS = 10 * 60_000;
/** Daily clean-up from this UB hour on (once per UB calendar day). */
const RETENTION_HOUR_UB = 3;

export type ScheduledDeps = {
  db: Db;
  d1: D1Database;
  /** OpenNext build id: tag cache rows are keyed `<buildId>/<tag>`. */
  buildId: string | undefined;
  origin: string;
  fetcher: Fetcher | undefined;
  cache: Cache | undefined;
  now?: number;
};

async function readJobs(db: Db): Promise<JobsState> {
  const [row] = await db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, JOBS_KEY))
    .limit(1);
  return parseJobs(row?.value);
}

async function writeJobs(db: Db, state: JobsState) {
  await db
    .insert(settings)
    .values({ key: JOBS_KEY, value: state })
    .onConflictDoUpdate({ target: settings.key, set: { value: state, updatedAt: new Date() } });
}

/** The rows whose times matter to the public pages, limited to the window. */
async function readClockInput(db: Db, from: number, to: number) {
  const a = new Date(from);
  const b = new Date(to);
  const within = (col: Parameters<typeof gt>[0]) => and(gt(col, a), lte(col, b));
  const [n, e, p] = await Promise.all([
    db
      .select({ slug: news.slug, publishedAt: news.publishedAt })
      .from(news)
      .where(
        and(eq(news.status, "published"), isNotNull(news.publishedAt), within(news.publishedAt)),
      ),
    db
      .select({
        slug: events.slug,
        startsAt: events.startsAt,
        endsAt: events.endsAt,
        signupDeadline: events.signupDeadline,
      })
      .from(events)
      .where(
        and(
          eq(events.published, true),
          or(within(events.startsAt), within(events.endsAt), within(events.signupDeadline)),
        ),
      ),
    db
      .select({ opensAt: recruitmentPeriods.opensAt, closesAt: recruitmentPeriods.closesAt })
      .from(recruitmentPeriods)
      .where(or(within(recruitmentPeriods.opensAt), within(recruitmentPeriods.closesAt))),
  ]);
  const ms = (d: Date | null) => (d ? d.getTime() : null);
  return {
    news: n.map((r) => ({ slug: r.slug, publishedAt: ms(r.publishedAt) })),
    events: e.map((r) => ({
      slug: r.slug,
      startsAt: r.startsAt.getTime(),
      endsAt: ms(r.endsAt),
      signupDeadline: ms(r.signupDeadline),
    })),
    periods: p.map((r) => ({ opensAt: r.opensAt.getTime(), closesAt: r.closesAt.getTime() })),
  };
}

/** Writes stale marks exactly like OpenNext's D1 tag cache does for `revalidateTag(…, "max")`. */
export async function markTagsStale(d1: D1Database, buildId: string, tags: string[], now: number) {
  if (tags.length === 0) return;
  await d1.batch(
    tags.map((tag) =>
      d1
        .prepare(
          "INSERT INTO revalidations (tag, revalidatedAt, stale, expire) VALUES (?, ?, ?, ?)",
        )
        .bind(`${buildId}/${tag}`.replaceAll("//", "/"), now, now, now + TAG_EXPIRE_MS),
    ),
  );
}

/** Marks and refreshes the pages of a change; returns the refreshed paths. */
export async function refreshPublicChange(deps: ScheduledDeps, change: PublicChange, now: number) {
  const plan = planRefresh(change);
  if (!deps.buildId) throw new Error("OPEN_NEXT_BUILD_ID is not set");
  await markTagsStale(deps.d1, deps.buildId, plan.tags, now);
  const results = await warmPublicPages({
    origin: deps.origin,
    paths: plan.paths,
    fetcher: deps.fetcher,
    cache: deps.cache,
    budgetMs: 60_000,
  });
  return results;
}

const ubDay = (t: number) => new Date(t + UB_OFFSET_MS).toISOString().slice(0, 10);
const ubHour = (t: number) => new Date(t + UB_OFFSET_MS).getUTCHours();

export async function runScheduled(deps: ScheduledDeps): Promise<JobsState> {
  const now = deps.now ?? Date.now();
  const state = await readJobs(deps.db);

  // 1. Public clock
  const from = Math.max(state.clock?.lastRunAt ?? now - FIRST_WINDOW_MS, now - MAX_WINDOW_MS);
  try {
    const change = clockChanges(await readClockInput(deps.db, from, now), from, now);
    let refreshed = 0;
    if (change) {
      const results = await refreshPublicChange(deps, change, now);
      refreshed = results.length;
      logger.info("clock", "public pages refreshed", {
        all: change.content === null,
        paths: results.map((r) => `${r.path}:${r.status}`),
      });
    }
    state.clock = {
      lastRunAt: now,
      ok: true,
      lastChangeAt: change ? now : (state.clock?.lastChangeAt ?? null),
      lastRefreshed: change ? refreshed : (state.clock?.lastRefreshed ?? 0),
      error: null,
    };
  } catch (err) {
    logger.error("clock", "public clock failed", err);
    // lastRunAt stays: the next run looks at the same moments again.
    state.clock = {
      ...(state.clock ?? { lastRunAt: from, lastChangeAt: null, lastRefreshed: 0 }),
      ok: false,
      error: err instanceof Error ? err.message.slice(0, 200) : String(err).slice(0, 200),
    };
  }

  // 2. Daily privacy clean-up
  const day = ubDay(now);
  if (ubHour(now) >= RETENTION_HOUR_UB && state.retention?.lastDay !== day) {
    try {
      const deleted = await purgeExpiredRejected(deps.db, now);
      await purgeStaleRateLimits(deps.db, now);
      logger.info("retention", "deleted expired rejected applications", { count: deleted });
      state.retention = { lastRunAt: now, lastDay: day, ok: true, deleted, error: null };
    } catch (err) {
      logger.error("retention", "failed", err);
      state.retention = {
        lastRunAt: now,
        lastDay: state.retention?.lastDay ?? null,
        ok: false,
        deleted: 0,
        error: err instanceof Error ? err.message.slice(0, 200) : String(err).slice(0, 200),
      };
    }
  }

  await writeJobs(deps.db, state);
  return state;
}
