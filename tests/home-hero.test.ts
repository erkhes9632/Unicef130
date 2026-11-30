/** Home page hero: the latest pin, else the newest post with a photo (lib/news/hero.ts). */
import { describe, expect, test } from "bun:test";
import { pickHomeHero } from "@/lib/news/hero";

const post = (
  id: string,
  publishedAt: string,
  extra: Partial<Parameters<typeof pickHomeHero>[0][number]> = {},
) => ({
  id,
  coverUrl: `/media/news/${id}.webp`,
  featured: false,
  featuredAt: null as string | null,
  publishedAt,
  ...extra,
});

describe("pickHomeHero", () => {
  test("no pin: the newest post with a photo (a new post takes over at once)", () => {
    const old = post("tree", "2026-05-01T00:00:00Z");
    const fresh = post("new", "2026-11-30T00:00:00Z");
    expect(pickHomeHero([old, fresh])).toEqual({ item: fresh, reason: "newest" });
  });

  test("posts without an uploaded photo never take the hero", () => {
    const noPhoto = post("text", "2026-12-01T00:00:00Z", { coverUrl: null });
    const placeholder = post("ph", "2026-12-02T00:00:00Z", { coverUrl: "/brand/placeholder.svg" });
    const photo = post("photo", "2026-01-01T00:00:00Z");
    expect(pickHomeHero([noPhoto, placeholder, photo])?.item.id).toBe("photo");
    expect(pickHomeHero([noPhoto, { ...noPhoto, featured: true }])).toBeNull();
    expect(pickHomeHero([])).toBeNull();
  });

  test("a pin wins over newer posts; several pins → the most recently pinned", () => {
    const pinnedOld = post("a", "2026-01-01T00:00:00Z", {
      featured: true,
      featuredAt: "2026-11-01T00:00:00Z",
    });
    const pinnedLater = post("b", "2025-12-01T00:00:00Z", {
      featured: true,
      featuredAt: "2026-11-20T00:00:00Z",
    });
    const newest = post("c", "2026-11-30T00:00:00Z");
    expect(pickHomeHero([newest, pinnedOld, pinnedLater])).toEqual({
      item: pinnedLater,
      reason: "pinned",
    });
  });

  test("a pin without a photo is skipped: the newest post shows", () => {
    const pin = post("p", "2026-11-01T00:00:00Z", {
      featured: true,
      featuredAt: "2026-11-29T00:00:00Z",
      coverUrl: null,
    });
    const newest = post("n", "2026-11-30T00:00:00Z");
    expect(pickHomeHero([pin, newest])).toEqual({ item: newest, reason: "newest" });
  });

  test("old pins without a pin time rank after timed pins", () => {
    const legacy = post("legacy", "2026-11-28T00:00:00Z", { featured: true });
    const timed = post("timed", "2026-01-01T00:00:00Z", {
      featured: true,
      featuredAt: "2026-11-02T00:00:00Z",
    });
    expect(pickHomeHero([legacy, timed])?.item.id).toBe("timed");
  });
});
