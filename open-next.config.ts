import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import doQueue from "@opennextjs/cloudflare/overrides/queue/do-queue";
import d1NextTagCache from "@opennextjs/cloudflare/overrides/tag-cache/d1-next-tag-cache";

/**
 * Public pages are ISR: rendered once, then served from the cache (Free plan: 10 ms CPU per
 * request, a full render takes far more). See README → Performance & caching.
 * - R2 holds the pages (one copy for every data centre). worker.ts keeps short-lived hot copies
 *   per data centre in the Cache API (EDGE_TTL) in front of it.
 * - No regional cache (`withRegionalCache`): its per-data-centre copies are only replaced in the
 *   data centre that re-rendered the page (the queue's), so visitors elsewhere — the club's own
 *   data centre in Ulaanbaatar — kept the old page for 30–60 minutes after an admin edit.
 * - Cache interception answers hits before the Next.js server is even loaded.
 * - The tag cache (table `revalidations` in the main D1) marks pages stale after admin edits
 *   (`revalidateTag(..., "max")`) and after time-based changes (cron, lib/jobs/scheduled.ts):
 *   visitors get the cached page while a Durable Object queue re-renders it in the background.
 * - Route modules load when the isolate starts (`onStart`, see worker.ts), so a cold request
 *   does not pay for them.
 * https://opennext.js.org/cloudflare/caching
 */
export default defineCloudflareConfig({
  incrementalCache: r2IncrementalCache,
  tagCache: d1NextTagCache,
  queue: doQueue,
  enableCacheInterception: true,
  routePreloadingBehavior: "onStart",
});
