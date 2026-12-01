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

/** A GET to an unknown URL: answered by worker.ts with the static 404 file (~1 ms CPU). */
const probeUrl = (base: string, id: string) => `${base}/__tail-probe-${id}`;

/**
 * Runs `wrangler tail` around `work`. Cloudflare's tail is best-effort: the session needs a few
 * seconds (sometimes much longer right after a deploy) before events flow, and events arrive a
 * few seconds late. A fixed wait lost every request when the session connected late ("no
 * events"), so readiness and the end of the stream are confirmed with probe requests that must
 * show up in the tail output.
 */
export async function tailWhile(
  base: string,
  wranglerEnv: string | undefined,
  work: () => Promise<void>,
  { connectMs = 45_000, attempts = 2 }: { connectMs?: number; attempts?: number } = {},
): Promise<{ text: string; error?: string }> {
  let lastErr = "";
  for (let attempt = 1; attempt <= attempts; attempt++) {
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
    let errText = "";
    const drain = async (s: ReadableStream<Uint8Array>, add: (t: string) => void) => {
      const decoder = new TextDecoder();
      const reader = s.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        add(decoder.decode(value, { stream: true }));
      }
    };
    const readers = Promise.all([
      drain(tail.stdout, (t) => (text += t)),
      drain(tail.stderr, (t) => (errText += t)),
    ]).catch(() => {});
    const waitFor = async (id: string, ms: number) => {
      const until = Date.now() + ms;
      while (Date.now() < until && tail.exitCode === null) {
        await fetch(probeUrl(base, id), { redirect: "manual" })
          .then((r) => r.arrayBuffer())
          .catch(() => null);
        await Bun.sleep(2500);
        if (text.includes(`__tail-probe-${id}`)) return true;
      }
      return false;
    };
    const stop = async () => {
      tail.kill();
      await readers;
    };

    if (!(await waitFor(`start-${Date.now()}`, connectMs))) {
      await stop();
      lastErr =
        `wrangler tail did not connect within ${connectMs / 1000} s (attempt ${attempt})` +
        (errText.trim() ? `: ${errText.trim().split("\n").slice(-3).join(" | ")}` : "") +
        " — logged in? `bunx wrangler whoami`";
      continue;
    }
    await work();
    // Everything sent before the end probe has been delivered once the probe itself shows up.
    await waitFor(`end-${Date.now()}`, 30_000);
    await stop();
    return { text };
  }
  return { text: "", error: lastErr };
}

export async function checkCpu(
  base: string,
  headers: Record<string, string> = {},
  { rounds = 3, wranglerEnv }: { rounds?: number; wranglerEnv?: string } = {},
): Promise<{ rows: CpuRow[]; failures: string[]; missing?: string[]; skipped?: string }> {
  const host = new URL(base).hostname;
  if (host === "localhost" || host === "127.0.0.1")
    return { rows: [], failures: [], skipped: "local address (no wrangler tail)" };
  const run = await tailWhile(base, wranglerEnv, async () => {
    for (let r = 0; r < rounds; r++)
      for (const path of KEY_PAGES) {
        const res = await fetch(base + path, { headers, redirect: "manual" }).catch(() => null);
        await res?.arrayBuffer();
        await Bun.sleep(700);
      }
  });
  if (run.error) return { rows: [], failures: [run.error] };
  const text = run.text;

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
  const lost = KEY_PAGES.filter((p) => !byPath.has(p));
  if (lost.length === KEY_PAGES.length) failures.push("wrangler tail: no events for the key pages");
  return { rows, failures, missing: lost };
}
