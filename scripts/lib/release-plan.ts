/**
 * Pure parts of `bun run release` (unit-tested in tests/release.test.ts).
 */

/** The version id printed by `wrangler versions upload` / `opennextjs-cloudflare upload`. */
export function parseUploadedVersion(output: string): string | null {
  return /Worker Version ID:\s*([0-9a-f-]{36})/i.exec(output)?.[1] ?? null;
}

/** The version serving 100 % of the traffic, from `wrangler deployments status --json`. */
export function parseLiveVersion(json: string): string | null {
  try {
    const status = JSON.parse(json) as {
      versions?: { version_id?: string; percentage?: number }[];
    };
    const live = status.versions?.filter((v) => v.percentage === 100) ?? [];
    return live.length === 1 ? (live[0]!.version_id ?? null) : null;
  } catch {
    return null;
  }
}

/**
 * The release, step by step. Visitors stay on `live` until the new version has warmed every
 * public page and passed the smoke test while pinned (0 %, reached only with the
 * version-override header); only then does it get 100 %.
 */
export function releaseSteps(live: string, next: string) {
  const deploy = (spec: string, message: string) => [
    "bunx",
    "wrangler",
    "versions",
    "deploy",
    ...spec.split(" "),
    "--message",
    message,
    "--yes",
  ];
  return {
    pin: deploy(`${live}@100% ${next}@0%`, `release ${next.slice(0, 8)}: pre-warm at 0%`),
    // Pre-rendered pages are cache hits (no pause); a page the Worker renders is followed by a
    // short pause, and two failures of a kind in a row stop it at once (scripts/warm-cache.ts).
    warm: ["bun", "scripts/warm-cache.ts", "--version", next],
    check: ["bun", "scripts/smoke.ts", "--version", next],
    unpin: deploy(
      `${live}@100%`,
      `release ${next.slice(0, 8)}: aborted, back to ${live.slice(0, 8)}`,
    ),
    promote: deploy(`${next}@100%`, `release ${next.slice(0, 8)}: live`),
    smokeLive: ["bun", "scripts/smoke.ts"],
    rollback: `bunx wrangler versions deploy ${live}@100% --yes`,
  };
}

/**
 * Environment of the release build: pre-render the public pages with the production data
 * (src/lib/prerender.ts, wrangler env "prerender" = remote D1, reads only).
 */
export const RELEASE_BUILD_ENV = {
  PRERENDER_PUBLIC: "release",
  NEXT_DEV_WRANGLER_ENV: "prerender",
} as const;

/** The release build must have pre-rendered the pages (else the warm-up renders them all). */
export function countPrerendered(cacheFiles: string[]) {
  const pages = cacheFiles.filter((f) => /APP_PAGE\/.+\/(mn|en)(\/|\.cache$)/.test(f));
  return {
    pages: pages.length,
    news: pages.filter((f) => /\/(mn|en)\/news\/[^/]+\.cache$/.test(f)).length,
    events: pages.filter((f) => /\/(mn|en)\/events\/[^/]+\.cache$/.test(f)).length,
  };
}
