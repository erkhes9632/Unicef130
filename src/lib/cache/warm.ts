/**
 * Refreshes public pages right after they were marked stale, instead of waiting for the next
 * visitor (no Next.js imports: also used by the Worker's cron job).
 *
 * For each path: the data-centre copy (worker.ts, EDGE_TTL) is dropped, then one GET goes
 * through the Worker itself (service binding WORKER_SELF_REFERENCE, its own invocation and CPU
 * budget). That request reads the stale page from the cache — OpenNext answers it at once and
 * hands the re-render to its Durable Object queue — or, for a page that was never cached (a new
 * news post), renders it. Visitors therefore only ever get cached pages. The copies are dropped
 * once more at the end: a visitor request that read the old page just before the stale mark
 * could have stored a copy in between.
 */

import { edgeCopyKeys } from "../edge-cache";

export type Fetcher = { fetch: (input: string, init?: RequestInit) => Promise<Response> };

export type WarmResult = { path: string; status: number | "error" | "skipped"; cache?: string };

/** Parallel requests: each stale page starts one background render (Free plan CPU bursts). */
const CONCURRENCY = 3;

export async function warmPublicPages(opts: {
  origin: string;
  paths: string[];
  fetcher: Fetcher | undefined;
  cache: Cache | undefined;
  /** Stop starting new requests after this (waitUntil work is cut after ~30 s). */
  budgetMs?: number;
  now?: () => number;
}): Promise<WarmResult[]> {
  const { origin, paths, fetcher, cache } = opts;
  const now = opts.now ?? Date.now;
  const deadline = now() + (opts.budgetMs ?? 20_000);
  const urls = paths.map((p) => `${origin}${p}`);
  const drop = () =>
    Promise.all(
      urls
        .flatMap(edgeCopyKeys)
        .map((u) => cache?.delete(new Request(u)).catch(() => false) ?? false),
    );
  await drop();
  const results: WarmResult[] = [];
  let next = 0;
  const worker = async () => {
    while (next < paths.length) {
      const i = next++;
      const path = paths[i]!;
      if (!fetcher || now() > deadline) {
        results.push({ path, status: "skipped" });
        continue;
      }
      try {
        const res = await fetcher.fetch(urls[i]!, {
          // The background re-render message needs the host (see worker.ts → withHost).
          headers: { host: new URL(urls[i]!).host, "x-club-warm": "1" },
        });
        // Read to the end: a page rendered by this request is stored when its body is done.
        await res.arrayBuffer();
        results.push({
          path,
          status: res.status,
          cache: res.headers.get("x-opennext-cache") ?? "",
        });
      } catch {
        results.push({ path, status: "error" });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, paths.length) }, worker));
  await drop();
  return results;
}
