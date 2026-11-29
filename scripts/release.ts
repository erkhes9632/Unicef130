/**
 * Safe production release (replaces `bun run deploy` for production):
 *
 *   1. build with the public pages pre-rendered from the production data, then upload a new
 *      Worker version (not live; the upload fills its page cache with those pages)
 *   2. deploy it at 0 % next to the live version (visitors stay on the live one)
 *   3. warm every public page ON THE NEW VERSION (cache:warm --version): mostly cache hits; it
 *      stops at once when two pages of a kind fail in a row
 *   4. smoke-test the new version (twice, every public page mn + en, /sign-in, /join)
 *   5. only then give it 100 %, and smoke-test the live site
 *
 * If step 3 or 4 fails, the new version is removed again (live version back to 100 % alone):
 * visitors never saw it. If step 5's check fails, it prints the rollback command.
 * Requests for a pinned version carry `Cloudflare-Workers-Version-Overrides`; the Worker never
 * stores a data-centre copy for them (src/lib/edge-cache.ts).
 *
 *   bun run release             # needs `bunx wrangler login` with the club's account
 *   bun run release -- --dry-run
 */
import { parseArgs } from "node:util";
import {
  countPrerendered,
  parseLiveVersion,
  parseUploadedVersion,
  RELEASE_BUILD_ENV,
  releaseSteps,
} from "./lib/release-plan";

const { values } = parseArgs({
  args: Bun.argv.slice(2),
  options: { "dry-run": { type: "boolean" } },
});
const dryRun = !!values["dry-run"];

/** Runs a command with the output shown live; returns exit code and the captured output. */
async function run(
  cmd: string[],
  env: Record<string, string> = {},
): Promise<{ code: number; output: string }> {
  const prefix = Object.entries(env)
    .map(([k, v]) => `${k}=${v} `)
    .join("");
  console.log(`\n$ ${prefix}${cmd.join(" ")}`);
  if (dryRun) return { code: 0, output: "" };
  const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe", env: { ...process.env, ...env } });
  let output = "";
  const pump = async (stream: ReadableStream<Uint8Array>, out: NodeJS.WriteStream) => {
    const decoder = new TextDecoder();
    const reader = stream.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const text = decoder.decode(value, { stream: true });
      output += text;
      out.write(text);
    }
  };
  await Promise.all([pump(proc.stdout, process.stdout), pump(proc.stderr, process.stderr)]);
  return { code: await proc.exited, output };
}

function stop(message: string): never {
  console.error(`\n${"=".repeat(72)}\n${message}\n${"=".repeat(72)}`);
  process.exit(1);
}

const status = await run(["bunx", "wrangler", "deployments", "status", "--json"]);
const live = dryRun
  ? "<live-version>"
  : parseLiveVersion(status.output.slice(status.output.indexOf("{")));
if (!live)
  stop(
    "✘ Could not tell which version is live (expected one version at 100 %). Nothing was changed.",
  );

// cf:build = OpenNext build + scripts/patch-bundle.ts (the same bundle as `bun run preview`),
// here with the public pages pre-rendered from the production data (src/lib/prerender.ts):
// the new version then serves them from its cache instead of rendering them on the Worker
// (a first render is 30–200 ms of CPU; the Free plan stops them after a short burst).
if ((await run(["bun", "run", "cf:build"], RELEASE_BUILD_ENV)).code !== 0)
  stop(
    "✘ Build failed. Nothing was changed.\n" +
      'The release build reads the production database (wrangler env "prerender", remote D1):\n' +
      "check `bunx wrangler whoami` and the output above.",
  );
if (!dryRun) {
  // `dot: true`: Bun.Glob skips dot-directories (.open-next) by default and found nothing.
  const files = [...new Bun.Glob(".open-next/cache/**/*.cache").scanSync({ cwd: ".", dot: true })];
  const counted = countPrerendered(files);
  console.log(
    `\nPre-rendered: ${counted.pages} pages (${counted.news} news, ${counted.events} events).`,
  );
  if (counted.pages < 20 || counted.news === 0 || counted.events === 0)
    stop(
      `✘ The build pre-rendered too few pages (${files.length} cache files in .open-next/cache), ` +
        "so the new version would have to render them on the Worker (CPU limit). Nothing was " +
        "uploaded. Check the build output above for the pre-render step.",
    );
}
const upload = await run(["bunx", "opennextjs-cloudflare", "upload"]);
const next = dryRun ? "<new-version>" : parseUploadedVersion(upload.output);
if (upload.code !== 0 || !next) stop("✘ Upload failed. Nothing went live.");

const steps = releaseSteps(live, next);
if ((await run(steps.pin)).code !== 0)
  stop(`✘ Could not add ${next} at 0 %. Nothing went live (still ${live}).`);

for (const [name, cmd] of [
  ["cache:warm on the new version", steps.warm],
  ["smoke test on the new version", steps.check],
] as const) {
  if ((await run(cmd)).code !== 0) {
    await run(steps.unpin);
    stop(
      `✘ ${name} FAILED. The new version ${next} was NOT made live; ${live} serves 100 %.\n` +
        `Debug the new version (still uploaded) with:\n` +
        `  bunx wrangler tail --format json --status error\n` +
        `  bun run smoke -- --version ${next}   # after re-adding it at 0 %:\n` +
        `  bunx wrangler versions deploy ${live}@100% ${next}@0% --yes`,
    );
  }
}

if ((await run(steps.promote)).code !== 0)
  stop(`✘ Could not make ${next} live. ${live} still serves 100 %.`);
if ((await run(steps.smokeLive)).code !== 0)
  stop(`✘ The LIVE smoke test failed after the switch. Roll back now:\n  ${steps.rollback}`);

console.log(`\n✓ Released ${next} (previous: ${live}). Roll back with: ${steps.rollback}`);
