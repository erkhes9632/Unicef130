/**
 * Fills the page cache after a deploy (each deploy starts with an empty cache, and a first render
 * costs far more CPU than the Free plan's 10 ms — visitors should only ever get cached pages).
 * GET requests only, one at a time. Each response is read to the end: dropping the connection
 * early cancels the request, and with it the render that would have filled the cache.
 *
 * Release builds pre-render the public pages (src/lib/prerender.ts), so on a new version most
 * pages are already cache hits (`x-opennext-cache: HIT`, ~1–5 ms of CPU): no pause after those.
 * A page the Worker had to render (30–200 ms of CPU; the Free plan only tolerates a burst of
 * those) is followed by `--pause` seconds (default 5).
 *
 * Fails fast: when two pages of the same kind fail in a row (`/news/a`, `/news/b`, or the same
 * section in mn and en), the rest of that kind would fail the same way — it stops at once and
 * prints why (e.g. Cloudflare's CPU stop, 503 / error 1102). A single failure is tried once
 * more at the end. Any page still failing → exit 1 (status, ray id, reason, body excerpt).
 *
 *   bun run cache:warm                       # SITE_URL from wrangler.jsonc
 *   bun run cache:warm -- --url http://localhost:8787
 *   bun run cache:warm -- --version <id>     # an uploaded version at 0 % (release pre-warm)
 *   bun run cache:warm -- --pause 12         # seconds after a page the Worker rendered
 */
import { parseArgs } from "node:util";
import {
  describeFailure,
  publicPaths,
  siteConfig,
  type Failure,
  versionHeaders,
  visit,
} from "./lib/site-check";
import { FailureStreaks, failureReason, pauseAfter } from "./lib/warm-plan";

const { values } = parseArgs({
  args: Bun.argv.slice(2),
  options: {
    url: { type: "string" },
    version: { type: "string" },
    pause: { type: "string" },
  },
});
const base = (values.url ?? siteConfig().siteUrl).replace(/\/+$/, "");
// --version <id>: check an uploaded version that is not live yet (release pre-warm).
const headers = versionHeaders(values.version);
const pinned = !!values.version;
if (!base) throw new Error("No site URL: pass --url");

const renderPauseMs = Math.max(0, Number(values.pause ?? 5)) * 1000;
const RETRY_AT_END_AFTER_MS = 10_000;
const after = pinned
  ? [`Version ${values.version} is NOT live: visitors were not affected.`]
  : ["The new version is LIVE. Roll back now:", "  bunx wrangler rollback"];

const paths = await publicPaths(base, headers);
const streaks = new FailureStreaks(2);
const failed: Failure[] = [];
let rendered = 0;
const started = Date.now();
for (const path of paths) {
  const result = await visit(base, path, headers);
  const ok = result.status !== 0 && result.status < 500;
  const hit = result.cache?.toUpperCase() === "HIT";
  if (ok && !hit) rendered++;
  console.log(`${result.status || "ERR"} ${ok ? (hit ? "cache" : "rendered") : "FAILED"} ${path}`);
  if (!ok) {
    failed.push(result);
    console.log(`    ↳ ${failureReason(result.status, result.body)}`);
  }
  const abort = streaks.record(path, ok);
  if (abort) {
    console.error(
      describeFailure("cache:warm", base, failed, [
        `Stopped early: ${abort.paths.length} pages of the kind ${abort.group} failed in a row ` +
          `(${abort.paths.join(", ")}); the remaining pages were not tried.`,
        `Reason: ${failureReason(failed.at(-1)!.status, failed.at(-1)!.body)}`,
        ...after,
      ]),
    );
    process.exit(1);
  }
  if (ok) await Bun.sleep(pauseAfter(result.cache ?? null, renderPauseMs));
}

// Single failures (not two of a kind in a row): one more try, a little later.
const stillFailed: Failure[] = [];
if (failed.length) {
  await Bun.sleep(RETRY_AT_END_AFTER_MS);
  for (const f of failed) {
    const again = await visit(base, f.path, headers);
    const ok = again.status !== 0 && again.status < 500;
    console.log(`${f.status || "ERR"} → retry ${again.status || "ERR"} ${f.path}`);
    if (!ok) stillFailed.push(again);
  }
}

const seconds = Math.round((Date.now() - started) / 1000);
console.log(
  `\n${paths.length} pages warmed in ${seconds} s (${paths.length - rendered - failed.length} from the cache, ${rendered} rendered).`,
);
if (stillFailed.length) {
  console.error(
    describeFailure("cache:warm", base, stillFailed, [
      `Reason: ${failureReason(stillFailed[0]!.status, stillFailed[0]!.body)}`,
      ...after,
    ]),
  );
  process.exit(1);
}
