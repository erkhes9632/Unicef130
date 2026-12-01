/**
 * CPU part of `bun run smoke` (read-only): `wrangler tail` runs while the key pages are requested
 * with GET a few times each (the cache is warm after cache:warm), then the CPU time Cloudflare
 * reports per request is checked against the Free plan's 10 ms. Any `exceededCpu` outcome
 * fails; so does a page whose median is over the limit (single slow requests are listed — a
 * cold isolate's first request can cost more). Skipped for local addresses (no tail there).
 */
const KEY_PAGES = ["/", "/en", "/news", "/gallery", "/sign-in", "/en/sign-in", "/join", "/en/join"];
const LIMIT_MS = 10;

type TailEvent = {
  outcome?: string;
  cpuTime?: number;
  event?: { request?: { url?: string } };
};

export type CpuRow = { path: string; n: number; median: number; max: number; exceeded: number };

function parseEvents(text: string): TailEvent[] {
  const out: TailEvent[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === "{") {
      if (depth++ === 0) start = i;
    } else if (c === "}" && --depth === 0 && start >= 0) {
      try {
        out.push(JSON.parse(text.slice(start, i + 1)) as TailEvent);
      } catch {
        // not an event
      }
      start = -1;
    }
  }
  return out;
}

export async function checkCpu(
  base: string,
  headers: Record<string, string> = {},
  { rounds = 3, wranglerEnv }: { rounds?: number; wranglerEnv?: string } = {},
): Promise<{ rows: CpuRow[]; failures: string[]; skipped?: string }> {
  const host = new URL(base).hostname;
  if (host === "localhost" || host === "127.0.0.1")
    return { rows: [], failures: [], skipped: "local address (no wrangler tail)" };
  const tail = Bun.spawn(
    [
      "bunx",
      "wrangler",
      "tail",
      "--format",
      "json",
      ...(wranglerEnv ? ["--env", wranglerEnv] : []),
    ],
    { stdout: "pipe", stderr: "pipe" },
  );
  let text = "";
  const reader = (async () => {
    const decoder = new TextDecoder();
    const stream = tail.stdout.getReader();
    for (;;) {
      const { done, value } = await stream.read();
      if (done) break;
      text += decoder.decode(value);
    }
  })();
  // The tail needs a few seconds to connect.
  await Bun.sleep(8000);
  for (let r = 0; r < rounds; r++)
    for (const path of KEY_PAGES) {
      const res = await fetch(base + path, { headers, redirect: "manual" }).catch(() => null);
      await res?.arrayBuffer();
      await Bun.sleep(700);
    }
  await Bun.sleep(6000);
  tail.kill();
  await reader.catch(() => {});

  const byPath = new Map<string, TailEvent[]>();
  for (const e of parseEvents(text)) {
    const url = e.event?.request?.url;
    if (!url || typeof e.cpuTime !== "number") continue;
    const u = new URL(url);
    if (u.hostname !== host || u.search) continue;
    if (!KEY_PAGES.includes(u.pathname)) continue;
    byPath.set(u.pathname, [...(byPath.get(u.pathname) ?? []), e]);
  }
  const rows: CpuRow[] = [];
  const failures: string[] = [];
  for (const path of KEY_PAGES) {
    const events = byPath.get(path) ?? [];
    if (!events.length) continue;
    const cpu = events.map((e) => e.cpuTime!).sort((a, b) => a - b);
    const row = {
      path,
      n: cpu.length,
      median: cpu[Math.floor(cpu.length / 2)]!,
      max: cpu.at(-1)!,
      exceeded: events.filter((e) => e.outcome === "exceededCpu").length,
    };
    rows.push(row);
    if (row.exceeded) failures.push(`${path}: ${row.exceeded} × exceededCpu (Error 1102)`);
    else if (row.median > LIMIT_MS)
      failures.push(`${path}: median ${row.median} ms CPU > ${LIMIT_MS}`);
  }
  if (!rows.length)
    failures.push("wrangler tail returned no events (logged in? `bunx wrangler whoami`)");
  return { rows, failures };
}
