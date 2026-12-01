/**
 * Site search in the browser (lib/search/match.ts) over the cached index, and the data-centre
 * copies that make /search, /search-index.json and in-app navigation cost no render.
 */
import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";
import { planRefresh } from "@/lib/cache/public-sections";
import {
  EDGE_TTL,
  edgeCacheable,
  edgeCopyUrl,
  FILE_TTL,
  fileCacheable,
  fileTtl,
  rscCopyKey,
  toRscCopy,
} from "@/lib/edge-cache";
import { checkRoute } from "@/lib/not-found-route";
import { normalizeQuery, runSearch, snippet, type SearchIndex } from "@/lib/search/match";

const news = (id: string, title: string, extra: string[] = []) => ({
  item: {
    id,
    slug: id,
    title,
    excerpt: "",
    coverUrl: null,
    category: "activity" as const,
    featured: false,
    publishedAt: "2026-01-01T00:00:00.000Z",
    schoolYear: "2025-2026",
    untranslated: false,
  },
  match: [title, ...extra],
});
const event = (id: string, title: string, location = "") => ({
  item: {
    id,
    slug: id,
    title,
    summary: "",
    location,
    startsAt: "2026-01-01T00:00:00.000Z",
    endsAt: null,
    allDay: true,
    direction: null,
    year: "2025-2026",
    untranslated: false,
  },
  match: [title, "", "", "", location],
});

const index: SearchIndex = {
  news: [
    news("n1", "Мод тарих аян", ["Tree planting", "excerpt", "", "байгаль"]),
    news("n2", "Волейболын тэмцээн"),
    ...Array.from({ length: 25 }, (_, i) => news(`m${i}`, `UNICEF мэдээ ${i}`)),
  ],
  events: [event("e1", "Хандивын өдөр", "130-р сургууль")],
  albums: [{ id: "a1", slug: "mod", title: "Мод тарих", description: "", schoolYear: "2025-2026" }],
  faqs: [{ id: "f1", question: "Яаж элсэх вэ?", answer: "Гишүүн болох товч" }],
  about: ["Манай клуб 2025 онд байгуулагдсан. UNICEF-ийн хүүхдийн эрхийн зарчмыг баримтална."],
};

describe("search rules (same as the old server search)", () => {
  test("case-insensitive, Cyrillic, any matched field (other language, tags, place)", () => {
    expect(runSearch(index, "МОД").news.map((n) => n.id)).toEqual(["n1"]);
    expect(runSearch(index, "tree").news.map((n) => n.id)).toEqual(["n1"]);
    expect(runSearch(index, "байгаль").news.map((n) => n.id)).toEqual(["n1"]);
    expect(runSearch(index, "сургууль").events.map((e) => e.id)).toEqual(["e1"]);
    expect(runSearch(index, "мод").albums.map((a) => a.id)).toEqual(["a1"]);
    expect(runSearch(index, "элсэх").faqs.map((f) => f.id)).toEqual(["f1"]);
  });

  test("limits, order and total", () => {
    const r = runSearch(index, "unicef");
    expect(r.news).toHaveLength(20);
    expect(r.news[0]!.id).toBe("m0");
    expect(r.about).toContain("UNICEF");
    expect(r.total).toBe(21);
    expect(runSearch(index, "zzzz").total).toBe(0);
  });

  test("query is trimmed and capped; snippet around the match", () => {
    expect(normalizeQuery("  мод  ")).toBe("мод");
    expect(normalizeQuery("x".repeat(150))).toHaveLength(100);
    expect(normalizeQuery(null)).toBe("");
    expect(snippet("a".repeat(300) + "UNICEF" + "b".repeat(300), "unicef")).toContain("UNICEF");
  });

  test("the index holds card fields only (no article bodies or private fields)", () => {
    const src = readFileSync("src/lib/data/search.ts", "utf8");
    expect(src).not.toMatch(/content|phone|email|hours/i);
    for (const f of ["src/lib/data/news.ts", "src/lib/data/events.ts"]) {
      const body = readFileSync(f, "utf8")
        .split(/ForSearch\(/)[1]!
        .split("\n}\n")[0]!;
      expect(body).not.toMatch(/content:/);
    }
  });
});

const req = (path: string, headers: Record<string, string> = {}, method = "GET") =>
  new Request(`https://example.org${path}`, { method, headers });

describe("search page and index: cached, one copy for every query", () => {
  test("the page is copied once, whatever the query", () => {
    expect(edgeCacheable(req("/search?q=мод"))).toBe(true);
    expect(edgeCopyUrl(req("/search?q=мод"))).toBe("https://example.org/search");
    expect(edgeCopyUrl(req("/en/search?q=a&x=1"))).toBe("https://example.org/en/search");
    // Other pages keep their query in the key.
    expect(edgeCopyUrl(req("/news?category=charity"))).toBe(
      "https://example.org/news?category=charity",
    );
  });

  test("the index: a data-centre copy (60 s) without a query; other files still 404", () => {
    expect(fileCacheable(req("/search-index.json"))).toBe(true);
    expect(fileCacheable(req("/en/search-index.json"))).toBe(true);
    expect(fileCacheable(req("/search-index.json?x=1"))).toBe(false);
    expect(fileCacheable(req("/search-index.json", {}, "POST"))).toBe(false);
    expect(fileCacheable(req("/other.json"))).toBe(false);
    expect(fileTtl("/search-index.json")).toBe(EDGE_TTL);
    expect(fileTtl("/sitemap.xml")).toBe(FILE_TTL);
    expect(checkRoute("/search-index.json")).toEqual({ kind: "app" });
    expect(checkRoute("/en/search-index.json")).toEqual({ kind: "app" });
    expect(checkRoute("/search/index.json").kind).toBe("missing");
  });

  test("edits to news, events, albums, About and site-wide ones refresh the index", () => {
    for (const content of ["news", "events", "albums", "about"] as const) {
      const plan = planRefresh({ content: [content], detailPaths: [] });
      expect(plan.paths).toContain("/search-index.json");
      expect(plan.paths).toContain("/en/search-index.json");
    }
    expect(planRefresh({ content: null, detailPaths: [] }).paths).toContain("/search-index.json");
    expect(planRefresh({ content: ["members"], detailPaths: [] }).paths).not.toContain(
      "/search-index.json",
    );
  });

  test("the page reads no query on the server; the index is never stored by Next", () => {
    // ISR would re-render it through OpenNext's queue at /mn/search/index.json — a redirect.
    const route = readFileSync("src/app/[locale]/search/index.json/route.ts", "utf8");
    expect(route).toContain('export const dynamic = "force-dynamic"');
    const page = readFileSync("src/app/[locale]/search/page.tsx", "utf8");
    expect(page).not.toMatch(/searchParams|force-dynamic/);
  });
});

describe("RSC copies (in-app navigation and prefetch of public pages)", () => {
  const rsc = { rsc: "1", "next-router-prefetch": "1", "next-url": "/news" };

  test("public pages only, plain `_rsc` query, no writes/pins", async () => {
    expect(await rscCopyKey(req("/news?_rsc=abc", rsc))).toMatch(
      /^https:\/\/example\.org\/news\?edge-rsc=[0-9a-f]{64}$/,
    );
    for (const [path, headers, method] of [
      ["/news?_rsc=abc", { ...rsc, rsc: "" }, "GET"],
      ["/news?_rsc=abc", rsc, "POST"],
      ["/news?_rsc=abc", { ...rsc, "next-action": "x" }, "GET"],
      ["/news?_rsc=abc", { ...rsc, "cloudflare-workers-version-overrides": "x" }, "GET"],
      ["/news?_rsc=abc", { ...rsc, "x-prerender-revalidate": "x" }, "GET"],
      ["/news?_rsc=abc&__clerk_handshake=x", rsc, "GET"],
      ["/join?_rsc=abc", rsc, "GET"],
      ["/me?_rsc=abc", rsc, "GET"],
      ["/sign-in?_rsc=abc", rsc, "GET"],
      ["/admin?_rsc=abc", rsc, "GET"],
      ["/api/admin/stats?_rsc=abc", rsc, "GET"],
    ] as const)
      expect([path, method, await rscCopyKey(req(path, headers, method))]).toEqual([
        path,
        method,
        null,
      ]);
  });

  test("the key follows the headers, not the `_rsc` value (no cache poisoning)", async () => {
    const a = await rscCopyKey(req("/news?_rsc=same", rsc));
    const b = await rscCopyKey(req("/news?_rsc=same", { ...rsc, "next-router-state-tree": "x" }));
    const c = await rscCopyKey(req("/news?_rsc=other", rsc));
    expect(a).not.toBe(b);
    expect(a).toBe(c);
  });

  test("only cached RSC payloads without cookies are copied", () => {
    const flight = { "content-type": "text/x-component", "x-opennext-cache": "HIT" };
    expect(toRscCopy(new Response("0:{}", { headers: flight }), 60)).not.toBeNull();
    expect(
      toRscCopy(new Response("0:{}", { headers: { ...flight, "set-cookie": "a=b" } }), 60),
    ).toBeNull();
    expect(
      toRscCopy(new Response("0:{}", { headers: { ...flight, "x-opennext-cache": "MISS" } }), 60),
    ).toBeNull();
    expect(
      toRscCopy(
        new Response("<html>", { headers: { ...flight, "content-type": "text/html" } }),
        60,
      ),
    ).toBeNull();
  });
});
