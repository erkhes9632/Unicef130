/**
 * Site search, run in the browser over the cached index (`/search-index.json`, built by
 * lib/data/search.ts). Pure: no server or browser APIs, unit-tested in tests/search-match.test.ts.
 * The rules are the ones the old per-request search used on the server (same fields, order and
 * limits), so moving it to the browser changes nothing for visitors.
 */
import type { EventCardItem } from "@/components/events/event-card";
import type { NewsCardItem } from "@/components/news/news-card";

/** Case-insensitive "contains" on any of the texts (Cyrillic folds in JS, not in SQLite). */
export function textMatches(query: string, ...texts: (string | null | undefined)[]) {
  const q = query.toLocaleLowerCase();
  return texts.some((t) => !!t && t.toLocaleLowerCase().includes(q));
}

/** A short piece of `text` around the first match (for result snippets). */
export function snippet(text: string, query: string, size = 160) {
  const i = text.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
  if (i < 0 || text.length <= size) return text.slice(0, size);
  const start = Math.max(0, i - Math.floor(size / 3));
  return `${start > 0 ? "…" : ""}${text.slice(start, start + size).trim()}…`;
}

/** One locale's searchable public content (published items only, newest first). */
export type SearchIndex = {
  /** `match`: the texts searched (both languages' titles/excerpts and the tags). */
  news: { item: NewsCardItem; match: string[] }[];
  events: { item: EventCardItem; match: string[] }[];
  albums: { id: string; slug: string; title: string; description: string; schoolYear: string }[];
  faqs: { id: string; question: string; answer: string }[];
  /** «Бидний тухай» texts in the page's language. */
  about: string[];
};

export const SEARCH_LIMITS = { news: 20, events: 20, albums: 12, faqs: 10 } as const;
/** Shorter queries show the hint instead of results. */
export const MIN_QUERY = 2;
export const MAX_QUERY = 100;

export function normalizeQuery(raw: string | null | undefined) {
  return (raw ?? "").trim().slice(0, MAX_QUERY);
}

export function runSearch(index: SearchIndex, rawQuery: string) {
  const query = normalizeQuery(rawQuery);
  const news = index.news
    .filter((n) => textMatches(query, ...n.match))
    .slice(0, SEARCH_LIMITS.news)
    .map((n) => n.item);
  const events = index.events
    .filter((e) => textMatches(query, ...e.match))
    .slice(0, SEARCH_LIMITS.events)
    .map((e) => e.item);
  const albums = index.albums
    .filter((a) => textMatches(query, a.title, a.description))
    .slice(0, SEARCH_LIMITS.albums);
  const faqs = index.faqs
    .filter((f) => textMatches(query, f.question, f.answer))
    .slice(0, SEARCH_LIMITS.faqs);
  const aboutHit = index.about.find((t) => textMatches(query, t));
  const about = aboutHit ? snippet(aboutHit, query) : null;
  const total = news.length + events.length + albums.length + faqs.length + (about ? 1 : 0);
  return { query, news, events, albums, faqs, about, total };
}
