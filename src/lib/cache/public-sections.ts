/**
 * Which cached public pages show which content (pure; shared by the admin Server Actions in
 * lib/admin/revalidate.ts and the Worker's cron job in lib/cache/public-clock.ts).
 *
 * Every public page carries implicit cache tags per route segment, e.g.
 * `_N_T_/[locale]/news/layout` for /news and /news/[slug], `_N_T_/[locale]/page` for home and
 * `_N_T_/[locale]/layout` for every page. A tag marks pages stale; the stale pages are then
 * re-rendered in the background (OpenNext Durable Object queue) — see README → Performance &
 * caching.
 */

export type Section =
  | "home"
  | "news"
  | "events"
  | "gallery"
  | "members"
  | "impact"
  | "about"
  | "support"
  | "faq"
  | "privacy"
  | "join";

/** What an edit changes → the public sections that show it. */
export const AFFECTS = {
  news: ["home", "news", "events"],
  events: ["home", "events", "news", "impact", "about"],
  albums: ["home", "gallery", "events", "news"],
  members: ["members", "about"],
  impact: ["home", "impact", "members", "about"],
  about: ["about"],
  support: ["support"],
  applications: ["join"],
} as const satisfies Record<string, readonly Section[]>;

export type EditedContent = keyof typeof AFFECTS;

/** Tag of every public page (settings, FAQ, enrollment: header, footer, banner). */
export const PUBLIC_PAGES_TAG = "_N_T_/[locale]/layout";

export const SECTION_PATH: Record<Section, string> = {
  home: "/",
  news: "/news",
  events: "/events",
  gallery: "/gallery",
  members: "/members",
  impact: "/impact",
  about: "/about",
  support: "/support",
  faq: "/faq",
  privacy: "/privacy",
  join: "/join",
};
export const ALL_SECTIONS = Object.keys(SECTION_PATH) as Section[];

export const sectionTag = (s: Section) =>
  s === "home" ? "_N_T_/[locale]/page" : `_N_T_/[locale]/${s}/layout`;

/** A public path in both languages (mn without a prefix, en under /en). */
export function bothLocales(path: string): string[] {
  return [path, `/en${path === "/" ? "" : path}`];
}

/** Implicit tag of one concrete page (the internal path carries the locale: /mn/…, /en/…). */
export function pageTags(path: string): string[] {
  const clean = path === "/" ? "" : path;
  return [`_N_T_/mn${clean}`, `_N_T_/en${clean}`];
}

/** `null` content = every public page. */
export type PublicChange = { content: EditedContent[] | null; detailPaths: string[] };

/**
 * The search index (`/search-index.json`, app/[locale]/search/index.json): built per request and
 * served from a data-centre copy (no cache tag), so it is only dropped and fetched again — by
 * every change to the content it lists, and by site-wide ones (FAQ, settings).
 */
export const SEARCH_INDEX_PATHS = ["/search-index.json", "/en/search-index.json"];
const IN_SEARCH_INDEX: readonly EditedContent[] = ["news", "events", "albums", "about"];

/** The cached /join view for signed-in visitors (app/[locale]/join/member). */
const JOIN_MEMBER_PATH = "/join/member";

/** The tags to mark and the pages (mn + en) to refresh for a change. */
export function planRefresh({ content, detailPaths }: PublicChange) {
  const sections =
    content === null ? ALL_SECTIONS : [...new Set(content.flatMap((c) => AFFECTS[c]))];
  const tags = content === null ? [PUBLIC_PAGES_TAG] : sections.map(sectionTag);
  // Detail pages first: a new or renamed item has no cached page yet (or a stale one) and is
  // what the admin opens next; then the sections in their order of importance.
  const details = [...new Set(detailPaths)];
  const paths = [
    ...details,
    ...sections.map((s) => SECTION_PATH[s]),
    // /join has two cached views; "/join" without a session refreshes the visitor one.
    ...(sections.includes("join") ? [JOIN_MEMBER_PATH] : []),
  ].flatMap(bothLocales);
  const search =
    content === null || content.some((c) => IN_SEARCH_INDEX.includes(c)) ? SEARCH_INDEX_PATHS : [];
  return { tags, sections, paths: [...new Set([...paths, ...search])] };
}
