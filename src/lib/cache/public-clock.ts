/**
 * Public pages are cached, but some of what they show depends on the clock, not on an edit:
 * a scheduled news post appears, an event becomes «Болж өнгөрсөн», volunteer sign-up closes,
 * a recruitment period opens or closes (banner, /join), the school year and the footer year
 * change. The Worker's cron job (every minute, lib/jobs/scheduled.ts) asks this module which of
 * those moments passed since its last run and refreshes exactly those pages.
 *
 * Pure: no database or Next.js code (unit-tested in tests/public-clock.test.ts).
 */
import { UB_OFFSET_MS } from "@/lib/dates/ub-time";
import type { PublicChange } from "./public-sections";

export type ClockInput = {
  news: { slug: string; publishedAt: number | null }[];
  events: {
    slug: string;
    startsAt: number;
    endsAt: number | null;
    signupDeadline: number | null;
  }[];
  periods: { opensAt: number; closesAt: number }[];
};

/** Longest window looked at (a cron outage of a week still catches up, older moments don't). */
export const MAX_WINDOW_MS = 7 * 86_400_000;

const inWindow = (t: number | null | undefined, from: number, to: number) =>
  t != null && t > from && t <= to;

/** 1 January and 1 September, 00:00 Ulaanbaatar time, of the given UB calendar year. */
function yearBoundaries(year: number) {
  return [Date.UTC(year, 0, 1) - UB_OFFSET_MS, Date.UTC(year, 8, 1) - UB_OFFSET_MS];
}

/**
 * The public change caused by the clock between `from` (exclusive) and `to` (inclusive), or
 * null when nothing changed.
 */
export function clockChanges(input: ClockInput, from: number, to: number): PublicChange | null {
  const start = Math.max(from, to - MAX_WINDOW_MS);
  const ubYear = (t: number) => new Date(t + UB_OFFSET_MS).getUTCFullYear();
  const calendar = [ubYear(start), ubYear(to)].flatMap(yearBoundaries);
  if (
    calendar.some((t) => inWindow(t, start, to)) ||
    input.periods.some((p) => inWindow(p.opensAt, start, to) || inWindow(p.closesAt, start, to))
  )
    return { content: null, detailPaths: [] };

  const news = input.news.filter((n) => inWindow(n.publishedAt, start, to));
  const events = input.events.filter(
    (e) =>
      inWindow(e.startsAt, start, to) ||
      inWindow(e.endsAt, start, to) ||
      inWindow(e.signupDeadline, start, to),
  );
  if (news.length === 0 && events.length === 0) return null;
  return {
    content: [
      ...(news.length ? (["news"] as const) : []),
      ...(events.length ? (["events"] as const) : []),
    ],
    detailPaths: [...news.map((n) => `/news/${n.slug}`), ...events.map((e) => `/events/${e.slug}`)],
  };
}
