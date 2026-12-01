import "server-only";
import type { Locale } from "@/i18n/routing";
import type { SearchIndex } from "@/lib/search/match";
import { listEventsForSearch } from "./events";
import { listFaqs } from "./faq";
import { listAlbums } from "./gallery";
import { pick } from "./localize";
import { listNewsForSearch } from "./news";
import { getSiteSettings } from "./settings";

/**
 * Everything the site search looks through, for one locale (served as the cached
 * `/search-index.json`; the search itself runs in the browser, lib/search/match.ts). Public
 * texts only — what the public pages already show.
 */
export async function buildSearchIndex(locale: Locale): Promise<SearchIndex> {
  const [news, events, albums, faqs, settings] = await Promise.all([
    listNewsForSearch(locale),
    listEventsForSearch(locale),
    listAlbums(locale),
    listFaqs(locale),
    getSiteSettings(),
  ]);
  const a = settings.about;
  return {
    news,
    events,
    albums: albums.map((x) => ({
      id: x.id,
      slug: x.slug,
      title: x.title,
      description: x.description,
      schoolYear: x.schoolYear,
    })),
    faqs: faqs.map((f) => ({ id: f.id, question: f.question, answer: f.answer })),
    about: [
      pick(locale, a.intro, a.introEn),
      pick(locale, a.mission, a.missionEn),
      ...(a.historyPublished ? [pick(locale, a.history, a.historyEn)] : []),
      ...a.values.flatMap((v) => [
        pick(locale, v.title, v.titleEn),
        pick(locale, v.body, v.bodyEn),
      ]),
    ].filter(Boolean),
  };
}
