/**
 * After an admin edit the public page must change within seconds: besides the stale mark, the
 * affected pages (sections + the item's own pages, old and new slug, mn + en) are refreshed
 * through the Worker itself after the response, their data-centre copies dropped.
 */
import { beforeEach, describe, expect, mock, test } from "bun:test";

const tags: string[] = [];
const deleted: string[] = [];
const fetched: string[] = [];
const pending: (() => Promise<void>)[] = [];
let refreshed = 0;
mock.module("next/cache", () => ({
  revalidateTag: (t: string, profile: string) => void tags.push(`${t}|${profile}`),
  refresh: () => void (refreshed += 1),
}));
mock.module("next/server", () => ({ after: (fn: () => Promise<void>) => void pending.push(fn) }));
mock.module("@/lib/seo", () => ({ getSiteUrl: async () => "https://site.test" }));
mock.module("@opennextjs/cloudflare", () => ({
  getCloudflareContext: async () => ({
    env: {
      WORKER_SELF_REFERENCE: {
        fetch: async (url: string, init: RequestInit) => {
          expect(new Headers(init.headers).get("host")).toBe("site.test");
          fetched.push(new URL(url).pathname);
          return new Response("ok", { headers: { "x-opennext-cache": "STALE" } });
        },
      },
    },
  }),
}));
(globalThis as unknown as { caches: unknown }).caches = {
  default: { delete: async (r: Request) => void deleted.push(new URL(r.url).pathname) },
};
const { revalidatePublic, revalidatePublicItem, revalidatePublicPage } =
  await import("@/lib/admin/revalidate");

const run = async () => {
  for (const fn of pending.splice(0)) await fn();
};

beforeEach(() => {
  tags.length = 0;
  deleted.length = 0;
  fetched.length = 0;
  pending.length = 0;
  refreshed = 0;
});

const NEWS_PAGES = [
  "/news/new-slug",
  "/en/news/new-slug",
  "/news/old-slug",
  "/en/news/old-slug",
  "/",
  "/en",
  "/news",
  "/en/news",
  "/events",
  "/en/events",
  // The search index lists the post too.
  "/search-index.json",
  "/en/search-index.json",
];

describe("revalidatePublic", () => {
  test("news edit: stale marks, then the sections and both slugs refreshed, mn + en", async () => {
    revalidatePublicItem("news", ["/news/new-slug", "/news/old-slug", null]);
    expect(tags).toEqual([
      "_N_T_/[locale]/page|max",
      "_N_T_/[locale]/news/layout|max",
      "_N_T_/[locale]/events/layout|max",
    ]);
    // Nothing is fetched before the response (the stale marks must be stored first).
    expect(fetched).toEqual([]);
    await run();
    // The item's own pages first (a new post has no cached page yet).
    expect(fetched.slice(0, 4)).toEqual(NEWS_PAGES.slice(0, 4));
    expect(fetched.sort()).toEqual([...NEWS_PAGES].sort());
    // Copies dropped before and after the refresh.
    expect(deleted.sort()).toEqual([...NEWS_PAGES, ...NEWS_PAGES].sort());
    // The admin page that made the edit is refreshed in the same round trip.
    expect(refreshed).toBe(1);
  });

  test("site-wide change (settings, FAQ, enrollment): one tag, every section refreshed", async () => {
    revalidatePublic();
    await run();
    expect(tags).toEqual(["_N_T_/[locale]/layout|max"]);
    for (const p of ["/", "/en/members", "/support", "/faq", "/en/faq", "/privacy", "/join"])
      expect(fetched).toContain(p);
  });

  test("one page (event sign-up): only its own tags and pages", async () => {
    revalidatePublicPage("/events/tree-planting");
    await run();
    expect(tags).toEqual([
      "_N_T_/mn/events/tree-planting|max",
      "_N_T_/en/events/tree-planting|max",
    ]);
    expect(fetched).toEqual(["/events/tree-planting", "/en/events/tree-planting"]);
  });
});
