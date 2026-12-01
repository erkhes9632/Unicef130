import { resolveLocale } from "@/i18n/locale";
import { buildSearchIndex } from "@/lib/data/search";

/**
 * `/search-index.json` and `/en/search-index.json` (rewrites in next.config.ts): what the search
 * page looks through in the browser. Built here at most once a minute per data centre: worker.ts
 * serves its data-centre copy (like sitemap.xml), and admin edits drop and rebuild it
 * (SEARCH_INDEX_PATHS in lib/cache/public-sections.ts). A search itself costs the Worker nothing.
 *
 * Not ISR: OpenNext would re-render a stale copy at its internal address /mn/search/index.json,
 * which redirects, so the index would never refresh.
 */
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/[locale]/search/index.json">,
) {
  const locale = await resolveLocale(params);
  return Response.json(await buildSearchIndex(locale));
}
