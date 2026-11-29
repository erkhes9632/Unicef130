import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Section } from "@/components/common/section";
import { GalleryGrid } from "@/components/gallery/gallery-grid";
import { Button } from "@/components/ui/button";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { getEventById } from "@/lib/data/events";
import { getAlbumBySlug } from "@/lib/data/gallery";
import { findSlugRedirect } from "@/lib/data/redirects";
import { formatDate, fromIsoDate } from "@/lib/dates/format";
import { albumParams } from "@/lib/prerender";
import { localizedPath, pageMetadata } from "@/lib/seo";

/** Pre-rendered by release builds (lib/prerender.ts); otherwise rendered on the first visit (ISR). */
export const generateStaticParams = albumParams;

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/gallery/[album]">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { album: slug } = await params;
  const album = await getAlbumBySlug(locale, slug);
  if (!album) return {};
  return pageMetadata({
    locale,
    path: `/gallery/${album.slug}`,
    title: album.title,
    description: album.description,
    image: album.coverUrl,
  });
}

export default async function AlbumPage({ params }: PageProps<"/[locale]/gallery/[album]">) {
  const locale = await resolveLocale(params);
  const { album: slug } = await params;
  const album = await getAlbumBySlug(locale, slug);
  if (!album) {
    // Renamed album: the old address moves permanently to the new one (like news and events).
    const to = await findSlugRedirect("albums", slug);
    if (to) permanentRedirect(localizedPath(locale, `/gallery/${to}`));
    notFound();
  }
  const t = await getTranslations("Gallery");
  const event = album.eventId ? await getEventById(locale, album.eventId) : null;

  return (
    <Section className="pt-8 sm:pt-12">
      <Button asChild variant="ghost" className="mb-6 -ml-3">
        <Link href="/gallery">
          <ArrowLeft /> {t("backToAlbums")}
        </Link>
      </Button>
      <header className="mb-8 max-w-3xl space-y-3">
        <h1 className="text-3xl font-bold sm:text-5xl">{album.title}</h1>
        <p className="text-lg text-muted-foreground">{album.description}</p>
        <p className="text-base text-muted-foreground sm:text-sm">
          <time dateTime={album.date}>{formatDate(locale, fromIsoDate(album.date), "long")}</time> ·{" "}
          {t("photos", { count: album.imageCount })}
          {event && (
            <>
              {" · "}
              <Link href={`/events/${event.slug}`} className="font-semibold underline">
                {event.title}
              </Link>
            </>
          )}
        </p>
      </header>
      <GalleryGrid images={album.images} title={album.title} />
    </Section>
  );
}
