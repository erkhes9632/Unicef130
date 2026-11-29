/**
 * Pure parts of `bun run cache:warm` (unit-tested in tests/release.test.ts).
 */

/**
 * The kind of page an address is, for "the same kind fails twice in a row": a detail page
 * stands for its whole section (`/news/a`, `/en/news/b` → `/news/*`); a section page is itself.
 */
export function routeGroup(path: string): string {
  const bare = path.replace(/^\/en(?=\/|$)/, "") || "/";
  const parts = bare.split("/").filter(Boolean);
  return parts.length >= 2 ? `/${parts[0]}/*` : `/${parts[0] ?? ""}`;
}

/** Why the warm-up stopped early, or null to go on. */
export type Abort = { group: string; paths: string[] } | null;

/**
 * Counts consecutive failures per kind of page. Two failures in a row of the same kind mean the
 * rest of that kind will fail the same way (e.g. every news page rendered on the Worker and
 * stopped for CPU): stop at once instead of waiting through the rest.
 */
export class FailureStreaks {
  private streak = new Map<string, string[]>();
  constructor(private readonly limit = 2) {}

  record(path: string, ok: boolean): Abort {
    const group = routeGroup(path);
    if (ok) {
      this.streak.delete(group);
      return null;
    }
    const paths = [...(this.streak.get(group) ?? []), path];
    this.streak.set(group, paths);
    return paths.length >= this.limit ? { group, paths } : null;
  }
}

/**
 * Pause after a page: none when it came from the cache (pre-rendered by the release build,
 * ~1–5 ms of CPU); `renderPauseMs` when the Worker had to render it (30–200 ms of CPU each, the
 * Free plan tolerates only a burst of those).
 */
export function pauseAfter(cacheHeader: string | null, renderPauseMs: number): number {
  return cacheHeader?.toUpperCase() === "HIT" ? 0 : renderPauseMs;
}

/** A plain-language reason for a failed page (Cloudflare's CPU stop answers 503 / error 1102). */
export function failureReason(status: number, body: string): string {
  if (status === 0) return "no answer (network error or timeout)";
  if (status === 503 || /Error code:?\s*1102|exceeded resource limits/i.test(body))
    return (
      "Cloudflare stopped the Worker for CPU (Free plan: 10 ms per request; error 1102 / 503). " +
      "The page was rendered on the Worker instead of coming from the cache: was it pre-rendered " +
      "by the release build (PRERENDER_PUBLIC=release, .open-next/cache)?"
    );
  if (status >= 500 && !body.trim()) return "the app's own 500 (see `wrangler tail`)";
  return `HTTP ${status}`;
}
