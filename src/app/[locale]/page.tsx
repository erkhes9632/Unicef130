import { ArrowUpRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { SocialLinks } from "@/components/brand/social-links";
import { CoverImage } from "@/components/common/cover-image";
import { Eyebrow, SectionHeading, TextLink } from "@/components/common/section";
import { PhotoMarquee } from "@/components/home/photo-marquee";
import { NewsCard } from "@/components/news/news-card";
import { Button } from "@/components/ui/button";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { categoryClasses } from "@/lib/category-colors";
import { getUpcomingEvents, listAllEvents } from "@/lib/data/events";
import { listAlbums } from "@/lib/data/gallery";
import { getLatestImpact } from "@/lib/data/impact";
import { pick } from "@/lib/data/localize";
import { listAllNews } from "@/lib/data/news";
import {
  getCurrentSchoolYear,
  getHomeStats,
  getSiteSettings,
  publicContact,
  safeExternalUrl,
  safeImageUrl,
} from "@/lib/data/settings";
import { formatDate, formatNumber } from "@/lib/dates/format";
import { isUploadedPhoto, pickHomeHero } from "@/lib/news/hero";
import { getRecruitmentState } from "@/lib/recruitment/data";
import { pageMetadata } from "@/lib/seo";
import { clubDirections } from "@/lib/types";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/[locale]">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return pageMetadata({ locale, path: "/", description: t("description") });
}

/** Only uploaded photos (R2 or https), never placeholders. */
const uploaded = isUploadedPhoto;

/**
 * Home page (design v3), from real data only: the hero story (pinned, else the newest with a
 * photo — lib/news/hero.ts), the headline numbers,
 * a year in photos, the three directions with their latest work, the latest news, how to join
 * or support, partners. A section without data says so in one polite line (or is left out).
 */
export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations();
  const [allNews, allEvents, albums, settings, impact, recruitment, upcoming, currentYear] =
    await Promise.all([
      listAllNews(locale),
      listAllEvents(locale),
      listAlbums(locale),
      getSiteSettings(),
      getLatestImpact().catch(() => null),
      getRecruitmentState(locale),
      getUpcomingEvents(locale, 1),
      getCurrentSchoolYear(),
    ]);
  const stats = await getHomeStats(
    locale,
    settings,
    { members: t("Home.stats.members"), events: t("Home.stats.events") },
    { featuredOnly: true },
  );
  const contact = publicContact(locale, settings.contact);
  const joinOpen = recruitment.phase === "open";
  const until = joinOpen
    ? t("Home.v2.joinUntil", { date: formatDate(locale, recruitment.closesAt, "long") })
    : "";

  // 1. Hero: the post pinned with «Нүүрэнд тогтоох» (latest pin), else the newest post with a
  // photo: a new post takes the hero as soon as it is published.
  const featured = pickHomeHero(allNews)?.item ?? null;
  const school = contact.address.split(",")[0]?.trim() || t("Footer.schoolPlace");
  const nextEvent = upcoming[0];
  const instagramLink = (chunks: React.ReactNode) =>
    contact.instagram ? (
      <a
        href={contact.instagram.url}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold underline decoration-1 underline-offset-4"
      >
        {chunks}
        <span className="sr-only"> ({t("Common.newTab")})</span>
      </a>
    ) : (
      chunks
    );
  const closedLine = contact.instagram
    ? t.rich("Home.v2.joinClosed", { ig: instagramLink })
    : t("Home.v2.joinClosedNoIg");

  // 2. Numbers: extra report figures (activities, online reach) as a small line.
  const statsExtra = impact?.total
    ? [
        `${impact.total.activities} ${t("Impact.activities").toLocaleLowerCase(locale)}`,
        ...(impact.total.online > 0
          ? [
              `${formatNumber(impact.total.online)} ${t("Home.impactOnline").toLocaleLowerCase(locale)}`,
            ]
          : []),
      ]
    : [];

  // 3. A year in photos: the newest album photos (two rows).
  const photos = albums
    .flatMap((a) =>
      a.images.slice(0, 4).map((img) => ({ ...img, albumSlug: a.slug, albumTitle: a.title })),
    )
    .filter((img) => uploaded(img.thumbUrl))
    .slice(0, 12);

  // 4. Directions: the latest photo per category + this school year's activity count.
  const directions = clubDirections.map((key) => {
    const cover =
      allNews.find((n) => n.category === key && uploaded(n.coverUrl))?.coverUrl ??
      allEvents.find((e) => e.direction === key && uploaded(e.coverUrl))?.coverUrl ??
      null;
    const count = allEvents.filter(
      (e) => e.direction === key && e.schoolYear === currentYear,
    ).length;
    return { key, cover, count };
  });

  // 5. Latest news (newest first). The hero post may appear here too, on purpose: the hero is
  // a photo teaser, this is the plain list of the three newest posts (unchanged behaviour).
  const latestNews = [...allNews]
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, 3);

  // 6. Partners and donation recipients (settings).
  const partners = settings.partners.map((p) => ({
    name: pick(locale, p.name, p.nameEn),
    logo: safeImageUrl(p.logoUrl),
    url: safeExternalUrl(p.url),
    beneficiary: p.type === "beneficiary",
  }));
  const partnerGroups = [
    { title: t("Home.v2.partners"), items: partners.filter((p) => !p.beneficiary) },
    { title: t("Home.v2.donated"), items: partners.filter((p) => p.beneficiary) },
  ].filter((g) => g.items.length > 0);

  return (
    <>
      {/* 1. Hero */}
      <section className="container-page grid items-center gap-10 pt-10 sm:pt-16 lg:grid-cols-2 lg:gap-12">
        <div className="flex flex-col gap-6 lg:gap-[26px]">
          <Eyebrow>{t("Home.v3.heroChip", { school })}</Eyebrow>
          <h1 className="type-hero">
            {t.rich("Home.v3.heroTitle", {
              hl: (chunks) => <span className="block text-link">{chunks}</span>,
            })}
          </h1>
          <p className="max-w-[500px] type-lead text-muted-foreground">
            {pick(locale, settings.club.description, settings.club.descriptionEn) ||
              t("Home.heroBody")}
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Button asChild size="lg" className="max-sm:w-full">
              <Link href="/news">
                {t("Home.v2.heroWork")} <ArrowUpRight aria-hidden="true" />
              </Link>
            </Button>
            {joinOpen ? (
              <Button asChild size="lg" variant="yellow" className="hide-for-members max-sm:w-full">
                <Link href="/join">{t("Common.joinCta")}</Link>
              </Button>
            ) : (
              <Button asChild size="lg" variant="outline" className="max-sm:w-full">
                <Link href="/about">{t("Home.v2.heroAbout")}</Link>
              </Button>
            )}
          </div>
          <div className="space-y-1 text-sm text-muted-foreground">
            <p>{joinOpen ? until : closedLine}</p>
            {nextEvent && (
              <p>
                <Link
                  href={`/events/${nextEvent.slug}`}
                  className="underline decoration-1 underline-offset-4 hover:text-foreground"
                >
                  {t("Home.v2.nextEvent", { title: nextEvent.title })}
                </Link>{" "}
                <span className="tabular-nums">
                  · {formatDate(locale, nextEvent.startsAt, "numeric")}
                </span>
              </p>
            )}
          </div>
        </div>

        {featured ? (
          <Link
            href={`/news/${featured.slug}`}
            className="group relative block"
            data-home-hero={featured.slug}
          >
            <div className="@container aspect-[4/3] overflow-hidden rounded-2xl bg-surface-2 md:aspect-video lg:aspect-auto lg:h-[520px] lg:rounded-3xl">
              <CoverImage
                src={featured.coverUrl}
                alt={featured.title}
                priority
                sizes="(min-width: 1024px) 50vw, 100vw"
              />
            </div>
            <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-3 rounded-[18px] bg-background py-3.5 pr-4 pl-5 sm:inset-x-[18px] sm:bottom-[18px]">
              <span className="min-w-0 text-sm leading-5">
                <span className="font-semibold text-muted-foreground">
                  {t(`News.categories.${featured.category}`)} ·{" "}
                  <span className="tabular-nums">
                    {formatDate(locale, featured.publishedAt, "numeric")}
                  </span>
                </span>
                <span className="line-clamp-2 text-[17px] leading-6 font-bold group-hover:underline group-hover:underline-offset-4">
                  {featured.title}
                </span>
              </span>
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground text-background"
              >
                <ArrowUpRight className="size-[18px]" />
              </span>
            </div>
          </Link>
        ) : (
          <p className="text-muted-foreground">{t("Home.v2.featuredEmpty")}</p>
        )}
      </section>

      {/* 2. Numbers */}
      {stats.length > 0 && (
        <section aria-labelledby="stats-title" className="container-page pt-16">
          <h2 id="stats-title" className="sr-only">
            {t("Home.statsTitle")}
          </h2>
          <dl className="grid grid-cols-2 gap-x-[18px] gap-y-8 lg:grid-cols-4">
            {stats.slice(0, 4).map((s, i) => (
              <div
                key={`${s.label}-${i}`}
                className="flex flex-col border-t-2 border-foreground pt-3.5"
              >
                <dd className="order-first text-[32px] leading-10 font-bold tracking-[-0.04em] tabular-nums sm:text-[44px] sm:leading-[52px]">
                  {s.value}
                </dd>
                <dt className="text-muted-foreground">{s.label.toLocaleLowerCase(locale)}</dt>
              </div>
            ))}
          </dl>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            {statsExtra.length > 0 && (
              <p className="text-sm text-muted-foreground tabular-nums">{statsExtra.join(" · ")}</p>
            )}
            <TextLink href="/impact">{t("Home.v2.factsReport")} →</TextLink>
          </div>
        </section>
      )}

      {/* 3. A year in photos */}
      <section aria-labelledby="photos-title" className="pt-16 lg:pt-24">
        <div className="container-page">
          <SectionHeading
            id="photos-title"
            title={t("Home.v3.galleryTitle")}
            dim={t("Home.v3.galleryDim")}
            action={
              <Button asChild variant="outline">
                <Link href="/gallery">
                  {t("Home.v3.galleryCta")} <ArrowUpRight aria-hidden="true" />
                </Link>
              </Button>
            }
          />
        </div>
        {photos.length === 0 ? (
          <p className="container-page text-muted-foreground">{t("Home.v2.galleryEmpty")}</p>
        ) : (
          <PhotoMarquee photos={photos} />
        )}
      </section>

      {/* 4. What we do: three category cards */}
      <section aria-labelledby="what-title" className="container-page pt-16 lg:pt-24">
        <SectionHeading
          id="what-title"
          title={t("Home.v3.whatTitle")}
          dim={t("Home.v3.whatDim")}
          action={
            <Button asChild variant="outline">
              <Link href="/about">
                {t("Home.v2.heroAbout")} <ArrowUpRight aria-hidden="true" />
              </Link>
            </Button>
          }
        />
        <ul className="grid gap-[18px] lg:grid-cols-3">
          {directions.map(({ key, cover, count }, i) => (
            <li key={key}>
              <Link
                href={{ pathname: "/news", query: { category: key } }}
                className={cn(
                  "group grid h-full gap-[18px] rounded-3xl p-[22px] text-on-accent md:grid-cols-[40%_1fr] lg:flex lg:min-h-[440px] lg:flex-col",
                  categoryClasses(key).fill,
                )}
              >
                <div className="flex items-center justify-between md:col-span-2 lg:col-span-1">
                  <span className="font-semibold tabular-nums opacity-70">0{i + 1}</span>
                  <span
                    aria-hidden="true"
                    className="flex size-10 items-center justify-center rounded-full bg-on-accent text-primary-foreground"
                  >
                    <ArrowUpRight className="size-[18px]" />
                  </span>
                </div>
                <div className="@container h-[180px] overflow-hidden rounded-xl bg-on-accent/10 md:h-full md:min-h-[180px] lg:h-[210px] lg:min-h-0">
                  {cover && (
                    <CoverImage src={cover} alt="" sizes="(min-width: 1024px) 33vw, 100vw" />
                  )}
                </div>
                <div className="lg:mt-auto">
                  <h3 className="text-[32px] leading-9 font-bold tracking-[-0.03em] group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4">
                    {t(`News.categories.${key}`)}
                  </h3>
                  <p className="mt-1.5 opacity-75">{t(`About.directions.${key}`)}</p>
                  {/* This school year's activities (left out while there are none yet). */}
                  {count > 0 && (
                    <span className="mt-3.5 inline-block rounded-full bg-on-accent/10 px-3 py-1.5 text-[13px] font-semibold">
                      {t("Home.v3.catCount", { count })}
                    </span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* 5. Latest news */}
      <section aria-labelledby="news-title" className="container-page pt-16 lg:pt-24">
        <SectionHeading
          id="news-title"
          title={t("Home.v3.newsTitle")}
          dim={t("Home.v3.newsDim")}
          action={
            <Button asChild variant="outline">
              <Link href="/news">
                {t("Home.v3.newsCta")} <ArrowUpRight aria-hidden="true" />
              </Link>
            </Button>
          }
        />
        {latestNews.length === 0 ? (
          <p className="text-muted-foreground">{t("Home.v3.newsEmpty")}</p>
        ) : (
          <div className="grid gap-x-[18px] gap-y-9 md:grid-cols-2 lg:grid-cols-3">
            {latestNews.map((n) => (
              <NewsCard key={n.id} item={n} />
            ))}
          </div>
        )}
      </section>

      {/* 6. Join / support band + partners */}
      <section aria-labelledby="join-title" className="container-page pt-16 lg:pt-24">
        <div className="flex flex-wrap items-center justify-between gap-6 rounded-2xl bg-yellow p-7 text-on-accent sm:rounded-4xl sm:p-14">
          <div className="max-w-[560px]">
            <h2
              id="join-title"
              className="text-[36px] leading-10 font-bold sm:text-[54px] sm:leading-[56px]"
            >
              {joinOpen ? t("Home.v3.joinOpenTitle") : t("Home.v3.joinClosedTitle")}
            </h2>
            <p className="mt-3.5 text-lg leading-7 opacity-80">
              {joinOpen ? t("Home.v3.joinOpenBody", { until }) : closedLine}
            </p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap">
            {joinOpen && (
              <Button
                asChild
                size="lg"
                className="hide-for-members bg-on-accent text-primary-foreground max-sm:w-full"
              >
                <Link href="/join">
                  {t("Common.joinCta")} <ArrowUpRight aria-hidden="true" />
                </Link>
              </Button>
            )}
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-on-accent text-on-accent max-sm:w-full"
            >
              <Link href="/support">{t("Home.v2.supportOther")}</Link>
            </Button>
          </div>
        </div>
        {(partnerGroups.length > 0 || settings.socials.length > 0) && (
          <div className="mt-10 flex flex-wrap items-center gap-2.5 text-[15px]">
            {partnerGroups.map((g, gi) => (
              <div key={g.title} className="contents">
                <h3
                  className={cn(
                    "mr-1.5 text-[15px] font-bold tracking-normal",
                    gi > 0 && "sm:ml-4",
                  )}
                >
                  {g.title}
                </h3>
                {g.items.map((p) => (
                  <span
                    key={p.name}
                    className="inline-flex items-center gap-2 rounded-full bg-surface-1 px-3.5 py-[7px] text-sm font-medium"
                  >
                    {p.logo && (
                      // eslint-disable-next-line @next/next/no-img-element -- small admin upload
                      <img
                        src={p.logo}
                        alt=""
                        width={20}
                        height={20}
                        loading="lazy"
                        className="size-5 rounded-full bg-white object-contain"
                      />
                    )}
                    {p.url ? (
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:underline"
                      >
                        {p.name}
                        <span className="sr-only"> ({t("Common.newTab")})</span>
                      </a>
                    ) : (
                      p.name
                    )}
                  </span>
                ))}
              </div>
            ))}
            {settings.socials.length > 0 && (
              <div className="sm:ml-auto">
                <SocialLinks socials={settings.socials} variant="icons" />
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}
