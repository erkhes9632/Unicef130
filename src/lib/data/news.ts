import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  gt,
  inArray,
  isNotNull,
  lt,
  lte,
  ne,
  sql,
} from "drizzle-orm";
import { cache } from "react";
import { getDb } from "@/db";
import { news } from "@/db/schema";
import type { Locale } from "@/i18n/routing";
import { schoolYearSql } from "@/lib/school-year-sql";
import { normalizeSdgs } from "@/lib/sdg";
import { newsCategories, type NewsCategory, type RichTextDoc } from "@/lib/types";
import { pick, untranslated } from "./localize";

export type NewsItem = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: RichTextDoc;
  coverUrl: string | null;
  category: NewsCategory;
  tags: string[];
  publishedAt: string;
  /** School year of the publication date ("2025-2026"), computed in SQL. */
  schoolYear: string;
  sdgs: number[];
  eventId: string | null;
  /**
   * «Нүүрэнд тогтоох» (pinned to the home page hero) and when it was pinned: the post's last
   * save (no separate column, so a release needs no migration).
   */
  featured: boolean;
  featuredAt: string | null;
  /** Search-engine title / description (empty → title / excerpt). */
  metaTitle: string;
  metaDescription: string;
  albumId: string | null;
  /** English page, no English title yet: the Mongolian text is shown with a badge. */
  untranslated: boolean;
};

/** Every column + the school year of the publication date (indexed `published_at`). */
const columns = {
  ...getTableColumns(news),
  schoolYear: schoolYearSql(sql`coalesce(${news.publishedAt}, ${news.createdAt})`),
};
type Row = typeof news.$inferSelect & { schoolYear: string };

/**
 * Cards and links (related posts, older/newer): every column except the article bodies — the
 * two rich-text JSON documents are the largest part of a row and would only be parsed and
 * thrown away (CPU on a cold render).
 */
const cardColumns = Object.fromEntries(
  Object.entries(columns).filter(([key]) => key !== "content" && key !== "contentEn"),
) as Omit<typeof columns, "content" | "contentEn">;
const EMPTY_DOC: RichTextDoc = { type: "doc", content: [] };
const toCard = (locale: Locale, r: Omit<Row, "content" | "contentEn">) =>
  toItem(locale, { ...r, content: EMPTY_DOC, contentEn: null } as Row);

function toItem(locale: Locale, r: Row): NewsItem {
  return {
    id: r.id,
    slug: r.slug,
    title: pick(locale, r.title, r.titleEn),
    untranslated: untranslated(locale, r.titleEn),
    excerpt: pick(locale, r.excerpt, r.excerptEn),
    content: pick(locale, r.content, r.contentEn),
    coverUrl: r.coverUrl,
    category: (newsCategories as readonly string[]).includes(r.category)
      ? (r.category as NewsCategory)
      : "activity",
    tags: r.tags ?? [],
    publishedAt: (r.publishedAt ?? r.createdAt).toISOString(),
    schoolYear: r.schoolYear,
    sdgs: normalizeSdgs(r.sdgs),
    eventId: r.eventId,
    featured: r.featured,
    featuredAt: r.featured ? r.updatedAt.toISOString() : null,
    // SEO fields are written in Mongolian only.
    metaTitle: locale === "mn" ? r.metaTitle : "",
    metaDescription: locale === "mn" ? r.metaDescription : "",
    albumId: r.albumId,
  };
}

/** Published and not scheduled in the future. */
const visible = () =>
  and(eq(news.status, "published"), isNotNull(news.publishedAt), lte(news.publishedAt, new Date()));

/**
 * Every visible post, newest first (the news page groups them by school year and filters and
 * pages them in the browser). Ties on the date keep a stable order (newest created first).
 */
export async function listAllNews(locale: Locale) {
  const db = await getDb();
  const rows = await db
    .select(columns)
    .from(news)
    .where(visible())
    .orderBy(desc(news.publishedAt), desc(news.createdAt));
  return rows.map((r) => toItem(locale, r));
}

/** One query per render: generateMetadata and the page share it (React `cache`). */
export const getNewsBySlug = cache(async (locale: Locale, slug: string) => {
  const db = await getDb();
  const [row] = await db
    .select(columns)
    .from(news)
    .where(and(visible(), eq(news.slug, slug)))
    .limit(1);
  return row ? toItem(locale, row) : null;
});

/** Up to `limit` other posts: the same category first, then the newest (one light query). */
export async function getRelatedNews(locale: Locale, item: NewsItem, limit = 3) {
  const db = await getDb();
  const rows = await db
    .select(cardColumns)
    .from(news)
    .where(and(visible(), ne(news.id, item.id)))
    .orderBy(sql`${news.category} = ${item.category} desc`, desc(news.publishedAt))
    .limit(limit);
  return rows.map((r) => toCard(locale, r));
}

/** The previous (older) and next (newer) published post, for the article footer. */
export async function getAdjacentNews(locale: Locale, item: NewsItem) {
  const db = await getDb();
  const at = new Date(item.publishedAt);
  const [older, newer] = await Promise.all([
    db
      .select(cardColumns)
      .from(news)
      .where(and(visible(), lt(news.publishedAt, at), ne(news.id, item.id)))
      .orderBy(desc(news.publishedAt))
      .limit(1),
    db
      .select(cardColumns)
      .from(news)
      .where(and(visible(), gt(news.publishedAt, at), ne(news.id, item.id)))
      .orderBy(asc(news.publishedAt))
      .limit(1),
  ]);
  return {
    older: older[0] ? toCard(locale, older[0]) : null,
    newer: newer[0] ? toCard(locale, newer[0]) : null,
  };
}

/**
 * Case-insensitive search. SQLite's LIKE/lower() only fold ASCII, so Cyrillic matching is done
 * in JS over the most recent posts (a club site has at most a few hundred).
 */
/**
 * Search index (lib/data/search.ts): visible posts, newest first, each with the texts the search
 * matches (both languages' title and excerpt, and the tags). No article bodies.
 */
export async function listNewsForSearch(locale: Locale) {
  const db = await getDb();
  const rows = await db
    .select(cardColumns)
    .from(news)
    .where(visible())
    .orderBy(desc(news.publishedAt))
    .limit(500);
  return rows.map((r) => {
    const item = toCard(locale, r);
    return {
      item: {
        id: item.id,
        slug: item.slug,
        title: item.title,
        excerpt: item.excerpt,
        coverUrl: item.coverUrl,
        category: item.category,
        featured: item.featured,
        publishedAt: item.publishedAt,
        schoolYear: item.schoolYear,
        untranslated: item.untranslated,
      },
      match: [r.title, r.titleEn ?? "", r.excerpt, r.excerptEn ?? "", ...(r.tags ?? [])],
    };
  });
}

/** Slugs of the published posts that report on the given events (eventId → slug). */
export async function getNewsSlugsForEvents(eventIds: string[]) {
  if (eventIds.length === 0) return new Map<string, string>();
  const db = await getDb();
  const rows = await db
    .select({ eventId: news.eventId, slug: news.slug })
    .from(news)
    .where(and(visible(), inArray(news.eventId, eventIds)));
  return new Map(rows.filter((r) => r.eventId).map((r) => [r.eventId!, r.slug]));
}
