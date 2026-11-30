/**
 * Cached public pages that depend on the clock are refreshed when the moment passes
 * (cron every minute, lib/jobs/scheduled.ts → lib/cache/public-clock.ts).
 */
import { describe, expect, test } from "bun:test";
import { clockChanges, type ClockInput } from "@/lib/cache/public-clock";
import { planRefresh } from "@/lib/cache/public-sections";

const H = 3_600_000;
const T = Date.UTC(2026, 10, 30, 4, 0); // 2026-11-30 12:00 UB
const empty: ClockInput = { news: [], events: [], periods: [] };

describe("clockChanges", () => {
  test("nothing happened → null", () => {
    expect(clockChanges(empty, T - 60_000, T)).toBeNull();
  });

  test("scheduled news post: news sections + its page", () => {
    const input = { ...empty, news: [{ slug: "later", publishedAt: T - 30_000 }] };
    expect(clockChanges(input, T - 60_000, T)).toEqual({
      content: ["news"],
      detailPaths: ["/news/later"],
    });
    // Already handled by the previous run (exclusive start).
    expect(clockChanges(input, T - 30_000, T)).toBeNull();
  });

  test("event ends / sign-up closes: events sections + its page", () => {
    const ev = { slug: "e", startsAt: T - 5 * H, endsAt: T - 10_000, signupDeadline: null };
    expect(clockChanges({ ...empty, events: [ev] }, T - 60_000, T)?.detailPaths).toEqual([
      "/events/e",
    ]);
    const deadline = { ...ev, endsAt: T + 5 * H, signupDeadline: T - 1 };
    expect(clockChanges({ ...empty, events: [deadline] }, T - 60_000, T)?.content).toEqual([
      "events",
    ]);
  });

  test("recruitment opens or closes: every public page (banner, /join)", () => {
    const opens = { ...empty, periods: [{ opensAt: T - 1000, closesAt: T + 24 * H }] };
    expect(clockChanges(opens, T - 60_000, T)).toEqual({ content: null, detailPaths: [] });
    const closes = { ...empty, periods: [{ opensAt: T - 48 * H, closesAt: T }] };
    expect(clockChanges(closes, T - 60_000, T)?.content).toBeNull();
  });

  test("1 September and 1 January (UB midnight): every page (school year, footer year)", () => {
    const sep1 = Date.UTC(2027, 8, 1) - 8 * H;
    expect(clockChanges(empty, sep1 - 60_000, sep1)).toEqual({ content: null, detailPaths: [] });
    const jan1 = Date.UTC(2027, 0, 1) - 8 * H;
    expect(clockChanges(empty, jan1 - 1, jan1 + 59_000)?.content).toBeNull();
    expect(clockChanges(empty, jan1 + 1, jan1 + 60_000)).toBeNull();
  });

  test("a long outage only looks back 7 days", () => {
    const input = { ...empty, news: [{ slug: "old", publishedAt: T - 8 * 24 * H }] };
    expect(clockChanges(input, 0, T)).toBeNull();
  });
});

describe("planRefresh", () => {
  test("all pages: the layout tag, every section in both languages", () => {
    const plan = planRefresh({ content: null, detailPaths: [] });
    expect(plan.tags).toEqual(["_N_T_/[locale]/layout"]);
    expect(plan.paths).toContain("/en/privacy");
    expect(plan.paths).toContain("/faq");
    expect(new Set(plan.paths).size).toBe(plan.paths.length);
  });
});
