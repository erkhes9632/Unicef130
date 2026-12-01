import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
} from "drizzle-orm";
import { cache } from "react";
import { getDb } from "@/db";
import { eventSignups, events } from "@/db/schema";
import type { Locale } from "@/i18n/routing";
import { placeHolding, signupOpen } from "@/lib/members/logic";
import { schoolYearSql } from "@/lib/school-year-sql";
import { normalizeSdgs } from "@/lib/sdg";
import { clubDirections, type ClubDirection, type RichTextDoc } from "@/lib/types";
import { pick, untranslated } from "./localize";

/** Report numbers for an activity (all optional; unknown values are null/empty). */
export type ActivityFacts = {
  /** As written in the report ("137", "50+", "~500", "School community"). */
  inPerson: string | null;
  online: number | null;
  donationAmount: number | null;
  partners: string[];
  beneficiaries: string[];
};

export type EventItem = {
  id: string;
  /** English page, no English title yet: the Mongolian text is shown with a badge. */
  untranslated: boolean;
  slug: string;
  title: string;
  summary: string;
  content: RichTextDoc;
  coverUrl: string | null;
  location: string;
  startsAt: string;
  endsAt: string | null;
  allDay: boolean;
  direction: ClubDirection | null;
  /** Report field «Хичээлийн жил» as entered (impact timeline); may be empty. */
  schoolYear: string | null;
  /** School year of the start date ("2025-2026", computed in SQL): grouping and labels. */
  year: string;
  sdgs: number[];
  facts: ActivityFacts;
};

/** Every column + the school year of the start date (indexed `starts_at`). */
const columns = { ...getTableColumns(events), year: schoolYearSql(events.startsAt) };
type Row = typeof events.$inferSelect & { year: string };

function toItem(locale: Locale, e: Row): EventItem {
  return {
    id: e.id,
    slug: e.slug,
    title: pick(locale, e.title, e.titleEn),
    untranslated: untranslated(locale, e.titleEn),
    summary: pick(locale, e.summary, e.summaryEn),
    content: pick(locale, e.content, e.contentEn),
    coverUrl: e.coverUrl,
    location: pick(locale, e.location, e.locationEn),
    startsAt: e.startsAt.toISOString(),
    endsAt: e.endsAt ? e.endsAt.toISOString() : null,
    allDay: e.allDay,
    direction: (clubDirections as readonly string[]).includes(e.direction ?? "")
      ? (e.direction as ClubDirection)
      : null,
    schoolYear: e.schoolYear,
    year: e.year,
    sdgs: normalizeSdgs(e.sdgs),
    facts: {
      inPerson: pick(locale, e.reachInPerson, e.reachInPersonEn) || null,
      online: e.reachOnline,
      donationAmount: e.donationAmount && e.donationAmount > 0 ? e.donationAmount : null,
      partners: e.partners ?? [],
      beneficiaries: e.beneficiaries ?? [],
    },
  };
}

const upcomingWhere = (now: Date) =>
  and(
    eq(events.published, true),
    or(gte(events.endsAt, now), and(isNull(events.endsAt), gte(events.startsAt, now))),
  );
const pastWhere = (now: Date) =>
  and(
    eq(events.published, true),
    or(lt(events.endsAt, now), and(isNull(events.endsAt), lt(events.startsAt, now))),
  );

export async function listEvents(locale: Locale, scope: "upcoming" | "past", limit = 100) {
  const db = await getDb();
  const now = new Date();
  const rows =
    scope === "upcoming"
      ? await db
          .select(columns)
          .from(events)
          .where(upcomingWhere(now))
          .orderBy(asc(events.startsAt))
          .limit(limit)
      : await db
          .select(columns)
          .from(events)
          .where(pastWhere(now))
          .orderBy(desc(events.startsAt))
          .limit(limit);
  return rows.map((r) => toItem(locale, r));
}

/** Every published event (the events page sorts and groups them in the browser). */
export async function listAllEvents(locale: Locale) {
  const db = await getDb();
  const rows = await db
    .select(columns)
    .from(events)
    .where(eq(events.published, true))
    .orderBy(desc(events.startsAt))
    .limit(500);
  return rows.map((r) => toItem(locale, r));
}

export async function getUpcomingEvents(locale: Locale, limit = 3) {
  return listEvents(locale, "upcoming", limit);
}

/** One query per render: generateMetadata and the page share it (React `cache`). */
export const getEventBySlug = cache(async (locale: Locale, slug: string) => {
  const db = await getDb();
  const [row] = await db
    .select(columns)
    .from(events)
    .where(and(eq(events.published, true), eq(events.slug, slug)))
    .limit(1);
  return row ? toItem(locale, row) : null;
});

/** See searchNews for why matching happens in JS. */
/**
 * Search index (lib/data/search.ts): published activities, newest first, each with the texts the
 * search matches (both languages' title and summary, and the place).
 */
export async function listEventsForSearch(locale: Locale) {
  const db = await getDb();
  const rows = await db
    .select(columns)
    .from(events)
    .where(eq(events.published, true))
    .orderBy(desc(events.startsAt))
    .limit(500);
  return rows.map((r) => {
    const item = toItem(locale, r);
    return {
      item: {
        id: item.id,
        slug: item.slug,
        title: item.title,
        summary: item.summary,
        location: item.location,
        startsAt: item.startsAt,
        endsAt: item.endsAt,
        allDay: item.allDay,
        direction: item.direction,
        year: item.year,
        untranslated: item.untranslated,
      },
      match: [r.title, r.titleEn ?? "", r.summary, r.summaryEn ?? "", r.location],
    };
  });
}

/** All published activities of a school year, oldest first (impact timeline, About page). */
export async function listYearActivities(locale: Locale, schoolYear: string) {
  const db = await getDb();
  const rows = await db
    .select(columns)
    .from(events)
    .where(and(eq(events.published, true), eq(events.schoolYear, schoolYear)))
    .orderBy(asc(events.startsAt));
  return rows.map((r) => toItem(locale, r));
}

export async function getEventById(locale: Locale, id: string) {
  const db = await getDb();
  const [row] = await db
    .select(columns)
    .from(events)
    .where(and(eq(events.published, true), eq(events.id, id)))
    .limit(1);
  return row ? toItem(locale, row) : null;
}

/** Published activities that belong to one of the club's directions, newest first. */
export async function listDirectionActivities(locale: Locale) {
  const db = await getDb();
  const rows = await db
    .select(columns)
    .from(events)
    .where(and(eq(events.published, true), isNotNull(events.direction)))
    .orderBy(desc(events.startsAt));
  return rows.map((r) => toItem(locale, r));
}

/**
 * Volunteer sign-up of an upcoming event for the public page: whether it is open and how many
 * places are left (no names). Null when sign-up is off.
 */
export async function getEventSignupInfo(eventId: string) {
  const db = await getDb();
  const [e] = await db
    .select({
      signupEnabled: events.signupEnabled,
      signupCapacity: events.signupCapacity,
      signupDeadline: events.signupDeadline,
      startsAt: events.startsAt,
    })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);
  if (!e?.signupEnabled) return null;
  const [taken] = await db
    .select({ n: count() })
    .from(eventSignups)
    .where(and(eq(eventSignups.eventId, eventId), inArray(eventSignups.status, [...placeHolding])));
  return {
    open: signupOpen(e),
    placesLeft: e.signupCapacity === null ? null : Math.max(0, e.signupCapacity - (taken?.n ?? 0)),
  };
}
