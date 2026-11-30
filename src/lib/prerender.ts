import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { routing } from "@/i18n/routing";
import { clerkPublishableKey } from "@/lib/auth/clerk";
import { listAllEvents } from "@/lib/data/events";
import { listAlbums } from "@/lib/data/gallery";
import { listAllNews } from "@/lib/data/news";
import { logger } from "@/lib/logger";

/**
 * Build-time pre-rendering of the public pages (release builds only).
 *
 * A first render costs 30–40 ms of CPU locally and several times that on Cloudflare — far over
 * the Free plan's 10 ms. A new version starts with an empty page cache, so before this every
 * page had to be rendered on the Worker by the release pre-warm, and after the burst allowance
 * (~30–50 renders) Cloudflare stopped the rest with 503 (release of 2026-11-29: every news and
 * event page). With `PRERENDER_PUBLIC` set, `next build` renders the pages instead (Node, no CPU
 * limit) and `opennextjs-cloudflare upload` puts them into the new version's page cache, so the
 * Worker only serves cache hits (~1–5 ms).
 *
 * - `PRERENDER_PUBLIC=release` (scripts/release.ts): data from the PRODUCTION database, read
 *   through the `prerender` environment in wrangler.jsonc (remote D1, reads only).
 * - `PRERENDER_PUBLIC=local`: local test data — for measuring with `bun run preview` only;
 *   such a bundle must never be uploaded (`bun run release` and `bun run deploy` always build
 *   again; a release build without the remote environment or the production URL stops here).
 * - unset (every other build): nothing is pre-rendered; pages render on their first visit (ISR).
 *
 * Only the build calls generateStaticParams; at runtime unknown slugs still render on demand.
 */
const MODE = process.env.PRERENDER_PUBLIC;
export const PRERENDER = MODE === "release" || MODE === "local";

/**
 * A release build must read the production data and URL: the `prerender` environment (remote
 * D1, production SITE_URL). Anything else (local .dev.vars, local D1) stops the build.
 */
async function assertReleaseData() {
  if (MODE !== "release") return;
  if (process.env.NEXT_DEV_WRANGLER_ENV !== "prerender")
    throw new Error("PRERENDER_PUBLIC=release needs NEXT_DEV_WRANGLER_ENV=prerender (remote D1).");
  // The cached /join shell must load Clerk (production key, see next.config.ts).
  if (!clerkPublishableKey().startsWith("pk_live_"))
    throw new Error(
      "Release pre-render: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY must be the production key.",
    );
  const { env } = await getCloudflareContext({ async: true });
  const site = String((env as { SITE_URL?: string }).SITE_URL ?? "");
  if (!site.startsWith("https://") || /localhost|127\.0\.0\.1/.test(site))
    throw new Error(`Release pre-render: SITE_URL must be the production URL, got "${site}".`);
}

/** `[locale]` params for the root layout. */
export async function localeParams() {
  if (MODE && !PRERENDER) throw new Error(`PRERENDER_PUBLIC must be "release" or "local".`);
  if (!PRERENDER) return [];
  await assertReleaseData();
  return routing.locales.map((locale) => ({ locale }));
}

type LocaleParams = { params: Promise<{ locale: string }> | { locale: string } };
const localeOf = async ({ params }: LocaleParams) =>
  (await params).locale === "en" ? ("en" as const) : ("mn" as const);

/**
 * Reads the slugs of one kind. A release build never pre-renders "nothing" quietly: a failed
 * read (login, database, binding) or an empty list stops the build with the reason, since the
 * new version would otherwise have to render those pages on the Worker.
 */
async function slugs(kind: string, read: () => Promise<{ slug: string }[]>) {
  let rows: { slug: string }[];
  try {
    rows = await read();
  } catch (err) {
    throw new Error(
      `Pre-render: reading the ${kind} from D1 failed (${MODE === "release" ? "remote production D1, wrangler env prerender — check \`bunx wrangler whoami\`" : "local D1"}): ${err instanceof Error ? err.message : String(err)}`,
      { cause: err },
    );
  }
  if (MODE === "release" && rows.length === 0)
    throw new Error(
      `Pre-render: the production database returned no published ${kind}. Refusing to build a ` +
        "release that would render them on the Worker (check the wrangler env prerender binding).",
    );
  logger.info("prerender", "slugs read", { kind, count: rows.length });
  return rows.map((r) => r.slug);
}

/** Published news slugs of a locale (untranslated posts have an English page too). */
export async function newsParams(props: LocaleParams) {
  if (!PRERENDER) return [];
  const locale = await localeOf(props);
  return (await slugs(`news (${locale})`, () => listAllNews(locale))).map((slug) => ({ slug }));
}

export async function eventParams(props: LocaleParams) {
  if (!PRERENDER) return [];
  const locale = await localeOf(props);
  return (await slugs(`events (${locale})`, () => listAllEvents(locale))).map((slug) => ({ slug }));
}

export async function albumParams(props: LocaleParams) {
  if (!PRERENDER) return [];
  const locale = await localeOf(props);
  return (await slugs(`albums (${locale})`, () => listAlbums(locale))).map((album) => ({ album }));
}

/** The bare /sign-in shell (Clerk's own sub-steps such as /sign-in/factor-one render on demand). */
export function signInParams() {
  return PRERENDER ? [{ "sign-in": [] as string[] }] : [];
}
