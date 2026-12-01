/**
 * The cron job (every minute): time-based changes reach the cached public pages (stale marks in
 * the tag cache exactly like `revalidateTag(…, "max")`, then the pages are refreshed), the daily
 * privacy clean-up runs once per Ulaanbaatar day, and each run is recorded for the admin panel.
 * Real schema (all migrations) in an in-memory SQLite database.
 */
import { readdirSync, readFileSync } from "node:fs";
import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/bun-sqlite";
import * as schema from "@/db/schema";
import { runScheduled } from "@/lib/jobs/scheduled";

const H = 3_600_000;

function setup() {
  const sqlite = new Database(":memory:");
  const dir = "drizzle/migrations";
  for (const f of readdirSync(dir)
    .filter((f) => /^\d{4}_.*\.sql$/.test(f))
    .sort())
    for (const stmt of readFileSync(`${dir}/${f}`, "utf8").split("--> statement-breakpoint"))
      if (stmt.trim()) sqlite.run(stmt);
  // Minimal D1 surface used by markTagsStale (prepare/bind + batch).
  const d1 = {
    prepare: (sql: string) => ({
      bind: (...args: unknown[]) => ({ sql, args }),
    }),
    batch: async (stmts: { sql: string; args: unknown[] }[]) =>
      stmts.map((s) => sqlite.prepare(s.sql).run(...(s.args as never[]))),
  } as unknown as D1Database;
  const fetched: string[] = [];
  const fetcher = {
    fetch: async (url: string) => {
      fetched.push(new URL(url).pathname);
      return new Response("ok", { headers: { "x-opennext-cache": "STALE" } });
    },
  };
  const db = drizzle(sqlite, { schema }) as never;
  const deps = (now: number) => ({
    db,
    d1,
    buildId: "BUILD",
    origin: "https://site.test",
    fetcher,
    cache: undefined,
    now,
  });
  return { sqlite, deps, fetched };
}

const tags = (sqlite: Database) =>
  sqlite
    .query("SELECT tag, revalidatedAt, stale, expire FROM revalidations ORDER BY tag")
    .all() as { tag: string; revalidatedAt: number; stale: number; expire: number }[];

describe("runScheduled", () => {
  test("first run: records itself, nothing to refresh", async () => {
    const { sqlite, deps, fetched } = setup();
    const now = Date.UTC(2026, 10, 30, 4, 0);
    const state = await runScheduled(deps(now));
    expect(state.clock).toMatchObject({ lastRunAt: now, ok: true, error: null });
    expect(fetched).toEqual([]);
    expect(tags(sqlite)).toEqual([]);
  });

  test("a scheduled news post goes live: tags marked like revalidateTag max, pages refreshed", async () => {
    const { sqlite, deps, fetched } = setup();
    const t0 = Date.UTC(2026, 10, 30, 4, 0);
    await runScheduled(deps(t0));
    sqlite.run(
      `INSERT INTO news (id, slug, title, content, status, published_at, created_at, updated_at)
       VALUES ('n1', 'later', 'Later', '{}', 'published', ${t0 + 30_000}, ${t0}, ${t0})`,
    );
    const t1 = t0 + 60_000;
    const state = await runScheduled(deps(t1));
    expect(state.clock?.lastChangeAt).toBe(t1);
    const rows = tags(sqlite);
    expect(rows.map((r) => r.tag).sort()).toEqual(
      [
        "BUILD/_N_T_/[locale]/page",
        "BUILD/_N_T_/[locale]/news/layout",
        "BUILD/_N_T_/[locale]/events/layout",
      ].sort(),
    );
    for (const r of rows) {
      expect(r.revalidatedAt).toBe(t1);
      expect(r.stale).toBe(t1);
      expect(r.expire).toBe(t1 + 365 * 24 * H);
    }
    expect(fetched.slice(0, 2)).toEqual(["/news/later", "/en/news/later"]);
    expect(fetched).toContain("/en");
    expect(fetched).toContain("/search-index.json");
    // The next run does not repeat it.
    fetched.length = 0;
    await runScheduled(deps(t1 + 60_000));
    expect(fetched).toEqual([]);
  });

  test("a recruitment period opening refreshes every page", async () => {
    const { sqlite, deps, fetched } = setup();
    const t0 = Date.UTC(2026, 10, 30, 4, 0);
    await runScheduled(deps(t0));
    sqlite.run(
      `INSERT INTO recruitment_periods (id, name, school_year, opens_at, closes_at, created_at, updated_at)
       VALUES ('p1', 'Fall', '2026-2027', ${t0 + 10_000}, ${t0 + 48 * H}, ${t0}, ${t0})`,
    );
    await runScheduled(deps(t0 + 60_000));
    expect(tags(sqlite).map((r) => r.tag)).toEqual(["BUILD/_N_T_/[locale]/layout"]);
    expect(fetched).toContain("/join");
  });

  test("daily clean-up: once per Ulaanbaatar day, from 03:00", async () => {
    const { deps } = setup();
    const before3 = Date.UTC(2026, 10, 29, 18, 30); // 02:30 UB on the 30th
    expect((await runScheduled(deps(before3))).retention).toBeUndefined();
    const at3 = Date.UTC(2026, 10, 29, 19, 1); // 03:01 UB
    const s = await runScheduled(deps(at3));
    expect(s.retention).toMatchObject({ ok: true, lastDay: "2026-11-30", deleted: 0 });
    const later = await runScheduled(deps(at3 + 5 * 60_000));
    expect(later.retention?.lastRunAt).toBe(at3);
  });
});
