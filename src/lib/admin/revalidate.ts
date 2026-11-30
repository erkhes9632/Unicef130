import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { refresh, revalidateTag } from "next/cache";
import { after } from "next/server";
import { type EditedContent, pageTags, planRefresh } from "@/lib/cache/public-sections";
import { warmPublicPages } from "@/lib/cache/warm";
import { logger } from "@/lib/logger";
import { getSiteUrl } from "@/lib/seo";

/**
 * After an admin edit the public pages that show the edited content must change within seconds
 * (README → Performance & caching):
 *
 * 1. Their cache tags are marked stale with stale-while-revalidate semantics ("max"): a visitor
 *    keeps getting the cached page (never a slow render on the Free plan's 10 ms CPU budget).
 * 2. After the response (`after`), those pages (mn + en, list pages and the item's own pages)
 *    are requested once through the Worker itself: the data-centre copies are dropped and each
 *    stale page is re-rendered by the background queue right away instead of on the next visit.
 *
 * Only the sections that show the content are marked (AFFECTS in lib/cache/public-sections.ts):
 * every re-render costs 40–300 ms of CPU in its own background request.
 */
export type { EditedContent };

/**
 * Marks the public pages that show `content` as stale and refreshes them. Without arguments
 * every public page is marked (site settings, FAQ and enrollment change the header, footer or
 * banner of every page); then the main pages are refreshed and detail pages on their next visit.
 */
export function revalidatePublic(...content: EditedContent[]) {
  refreshPublic(content.length ? content : null, []);
}

/** `revalidatePublic(content)` plus the item's own pages (old and new slug, both languages). */
export function revalidatePublicItem(content: EditedContent, detailPaths: (string | null)[]) {
  refreshPublic(
    [content],
    detailPaths.filter((p): p is string => !!p),
  );
}

/**
 * Kept for the member and school-year actions (names shown or hidden): the same refresh, the
 * given pages first.
 */
export function refreshPublicPages(content: EditedContent, paths: string[]) {
  refreshPublic([content], paths);
}

/**
 * One public page whose own data changed outside the admin panel (a member signs up for an
 * event: places left). Only that page is marked and refreshed.
 */
export function revalidatePublicPage(path: string) {
  for (const tag of pageTags(path)) revalidateTag(tag, "max");
  scheduleWarm([path, `/en${path === "/" ? "" : path}`]);
}

function refreshPublic(content: EditedContent[] | null, detailPaths: string[]) {
  const plan = planRefresh({ content, detailPaths });
  for (const tag of plan.tags) revalidateTag(tag, "max");
  scheduleWarm(plan.paths);
  // "max" is stale-while-revalidate and no longer refreshes the admin page that called the
  // action (Next 16): without this, a deleted row or a moved photo stayed on screen.
  try {
    refresh();
  } catch {
    // Not inside a Server Action (tests, scripts).
  }
}

/** Refreshes `paths` after the response, when the stale marks are stored. Never fatal. */
function scheduleWarm(paths: string[]) {
  try {
    after(async () => {
      try {
        const [{ env }, origin] = await Promise.all([
          getCloudflareContext({ async: true }),
          getSiteUrl(),
        ]);
        const results = await warmPublicPages({
          origin,
          paths,
          fetcher: env.WORKER_SELF_REFERENCE,
          cache: (caches as unknown as { default?: Cache }).default,
        });
        const failed = results.filter((r) => typeof r.status !== "number" || r.status >= 500);
        if (failed.length)
          logger.warn("revalidate", "some public pages were not refreshed", {
            failed: failed.map((r) => `${r.path}:${r.status}`),
          });
      } catch (err) {
        logger.warn("revalidate", "refresh of public pages failed", err);
      }
    });
  } catch {
    // Outside a request (scripts, tests): there is nothing to refresh.
  }
}
