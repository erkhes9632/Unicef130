/**
 * Post-deploy smoke test against the LIVE site (runs at the end of `bun run deploy`, after
 * `cache:warm`). Every public section in mn and en, every detail page from the sitemap, /sign-in
 * and /join — each requested twice, the second round a few seconds after the first, because a
 * broken render first answers 503 (Error 1102) and then 500 on every later request.
 *
 * Any 5xx in the second round (or twice in a row for the same address) fails with exit 1, the
 * body of the first failure and the command to roll back. GET requests only.
 *
 * Pages answered STALE (marked by an admin edit) must turn fresh within 45 s: read-only proof
 * that the background re-render works (scripts/lib/site-check.ts → stuckStale).
 *
 * Then a signed-out browser check (scripts/lib/clerk-check.ts): the Clerk sign-in card must
 * appear within 10 s on /sign-in, /en/sign-in, after clicking «Нэвтрэх» on / and /en, and on
 * /join (+ en). The HTML can be fine while clerk-js is blocked in the browser (2026-11-28).
 * The phone menu and key pages must show no raw translation keys (scripts/lib/menu-check.ts),
 * and `wrangler tail` must report the key pages under 10 ms CPU (scripts/lib/cpu-check.ts).
 *
 *   bun run smoke                            # SITE_URL from wrangler.jsonc
 *   bun run smoke -- --url http://localhost:8787
 *   bun run smoke -- --version <id>          # an uploaded version at 0 % (release check)
 */
import { parseArgs } from "node:util";
import { checkClerkWidgets } from "./lib/clerk-check";
import { checkCpu } from "./lib/cpu-check";
import { checkMobileMenu } from "./lib/menu-check";
import {
  describeFailure,
  publicPaths,
  stuckStale,
  type Result,
  siteConfig,
  versionHeaders,
  visit,
} from "./lib/site-check";

const { values } = parseArgs({
  args: Bun.argv.slice(2),
  options: { url: { type: "string" }, version: { type: "string" } },
});
const base = (values.url ?? siteConfig().siteUrl).replace(/\/+$/, "");
// --version <id>: check an uploaded version that is not live yet (release pre-warm).
const headers = versionHeaders(values.version);
const pinned = !!values.version;
if (!base) throw new Error("No site URL: pass --url");

const paths = await publicPaths(base, headers);
const bad = (r: Result) => r.status === 0 || r.status >= 500;

/** A few at a time, like normal traffic (the cache is warm; each answer is a cached page). */
async function round(): Promise<Result[]> {
  const out: Result[] = [];
  for (let i = 0; i < paths.length; i += 4)
    out.push(...(await Promise.all(paths.slice(i, i + 4).map((p) => visit(base, p, headers)))));
  return out;
}

const first = await round();
await Bun.sleep(5000);
const second = await round();

const failed = second.filter(bad);
const flaky = first.filter((r) => bad(r) && !failed.some((f) => f.path === r.path));
for (const r of second) console.log(`${r.status || "ERR"} ${r.path}`);
console.log(`\n${paths.length} addresses checked twice.`);
if (flaky.length)
  console.log(
    `Recovered on the second try (watch \`bunx wrangler tail --status error\`): ${flaky.map((r) => `${r.status} ${r.path}`).join(", ")}`,
  );
if (failed.length) {
  console.error(
    describeFailure(
      "smoke test",
      base,
      failed,
      pinned ? [`Version ${values.version} is NOT live: visitors were not affected.`] : undefined,
    ),
  );
  process.exit(1);
}
console.log("✓ No 5xx on any public page, /sign-in or /join (mn + en).");

// Admin edits mark pages stale; the background queue must replace them within seconds.
const stale = second.filter((r) => r.cache === "STALE").map((r) => r.path);
if (stale.length) {
  console.log(`${stale.length} page(s) answered STALE: waiting for their background re-render…`);
  const stuck = await stuckStale(base, stale, headers);
  if (stuck.length) {
    console.error(
      [
        "",
        "=".repeat(72),
        `✘ smoke test FAILED on ${base}: ${stuck.length} page(s) stay STALE (old content).`,
        "Admin edits would not reach these pages. Check the re-render queue:",
        "  bunx wrangler tail --format pretty   (HEAD requests from DOQueueHandler)",
        "=".repeat(72),
        ...stuck.map((p) => `  ${p}`),
      ].join("\n"),
    );
    process.exit(1);
  }
  console.log("✓ Stale pages were re-rendered in the background (admin edits reach the site).");
}

const clerk = await checkClerkWidgets(base, headers);
if (clerk.length) {
  console.error(
    [
      "",
      "=".repeat(72),
      `✘ smoke test FAILED on ${base}: the Clerk sign-in card did not appear (signed out).`,
      "=".repeat(72),
      ...clerk.map((f) => `  ${f}`),
      "",
      pinned
        ? `Version ${values.version} is NOT live: visitors were not affected.`
        : "If this version was just released, roll back now (`bun run release` prints the command).",
      "=".repeat(72),
    ].join("\n"),
  );
  process.exit(1);
}
console.log("✓ The Clerk sign-in card appears (signed out).");

const fail = (title: string, lines: string[]) => {
  console.error(
    [
      "",
      "=".repeat(72),
      `✘ smoke test FAILED on ${base}: ${title}`,
      "=".repeat(72),
      ...lines.map((f) => `  ${f}`),
      "",
      pinned
        ? `Version ${values.version} is NOT live: visitors were not affected.`
        : "If this version was just released, roll back now (`bun run release` prints the command).",
      "=".repeat(72),
    ].join("\n"),
  );
  process.exit(1);
};

const menu = await checkMobileMenu(base, headers);
if (menu.length) fail("phone menu / translations", menu);
console.log("✓ Phone menu and key pages: translated, no raw keys (mn + en).");

const cpu = await checkCpu(base, headers);
if (cpu.skipped) console.log(`- CPU check skipped: ${cpu.skipped}`);
else {
  for (const r of cpu.rows)
    console.log(`  CPU ${r.path}: median ${r.median} ms, max ${r.max} ms (${r.n} requests)`);
  if (cpu.missing?.length)
    console.log(`  (tail dropped every event for ${cpu.missing.join(", ")} — best-effort stream)`);
  if (cpu.failures.length) fail("CPU over the Free plan limit (10 ms)", cpu.failures);
  console.log("✓ Key pages stay under 10 ms CPU (wrangler tail).");
}
console.log("✓ Smoke test passed.");
