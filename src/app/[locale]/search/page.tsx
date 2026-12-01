import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/common/page-hero";
import { Section } from "@/components/common/section";
import { ClientMessages } from "@/components/providers/client-messages";
import { SearchForm, SearchResults } from "@/components/search/search-client";
import { searchNamespaces } from "@/i18n/client-namespaces";
import { resolveLocale } from "@/i18n/locale";
import { getPathname } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/search">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "Search" });
  return pageMetadata({
    locale,
    path: "/search",
    title: t("metaTitle"),
    description: t("description"),
    noIndex: true,
  });
}

/**
 * Cached like the other public pages (Free plan: no render per search). The browser reads `?q`
 * and searches the cached index (`/search-index.json`, app/[locale]/search/index.json).
 */
export default async function SearchPage({ params }: PageProps<"/[locale]/search">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations("Search");
  const indexUrl = `${locale === "en" ? "/en" : ""}/search-index.json`;

  return (
    <ClientMessages namespaces={searchNamespaces}>
      <PageHero title={t("title")} description={t("description")}>
        <SearchForm action={getPathname({ href: "/search", locale })} indexUrl={indexUrl} />
      </PageHero>
      <Section className="pt-8 sm:pt-10">
        <noscript>
          <p className="mb-4 text-muted-foreground">{t("noScript")}</p>
        </noscript>
        <SearchResults indexUrl={indexUrl} />
      </Section>
    </ClientMessages>
  );
}
