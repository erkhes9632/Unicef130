import { ArrowUpRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ViewTransition } from "react";
import { CoverImage } from "@/components/common/cover-image";
import { UntranslatedBadge } from "@/components/common/untranslated-badge";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { categoryClasses } from "@/lib/category-colors";
import type { NewsItem } from "@/lib/data/news";
import { formatDate } from "@/lib/dates/format";
import { newsCoverTransition } from "@/lib/motion/transitions";
import { displayYear } from "@/lib/school-year";
import { cn } from "@/lib/utils";

/** Fields a card shows (the search index sends only these to the browser). */
export type NewsCardItem = Pick<
  NewsItem,
  | "id"
  | "slug"
  | "title"
  | "excerpt"
  | "coverUrl"
  | "category"
  | "featured"
  | "publishedAt"
  | "schoolYear"
  | "untranslated"
>;

/** Hooks, not `await`: the same card renders on the server and in the search results. */
export function NewsCard({
  item,
  priority,
  showYear = false,
}: {
  item: NewsCardItem;
  priority?: boolean;
  /** Small school-year label (lists that are not grouped by year, e.g. search results). */
  showYear?: boolean;
}) {
  const t = useTranslations("News");
  const ty = useTranslations("SchoolYear");
  const locale = useLocale();

  const c = categoryClasses(item.category);

  // Image-top card (24 px photo, category tag, date, title). In a wide slot (the lead story)
  // the photo sits beside a larger title, excerpt and «Унших». Hover underlines the title.
  return (
    <article className="group relative flex w-full flex-col gap-3 @3xl:grid @3xl:grid-cols-[1.3fr_1fr] @3xl:items-center @3xl:gap-8">
      <ViewTransition name={newsCoverTransition(item.id)} share="morph" default="none">
        <div className="@container aspect-[16/11] overflow-hidden rounded-2xl bg-surface-2 @3xl:aspect-auto @3xl:h-[400px] @3xl:rounded-3xl">
          <CoverImage src={item.coverUrl} alt={item.title} priority={priority} />
        </div>
      </ViewTransition>
      <div className="flex flex-col gap-2.5 @3xl:gap-3.5">
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", c.tag)}>
            {t(`categories.${item.category}`)}
          </span>
          {item.featured && <Badge variant="outline">{t("featured")}</Badge>}
          <time dateTime={item.publishedAt} className="tabular-nums">
            {formatDate(locale as Locale, item.publishedAt, "numeric")}
          </time>
          {showYear && <span>· {ty("label", { year: displayYear(item.schoolYear) })}</span>}
          {item.untranslated && <UntranslatedBadge />}
        </div>
        <h3
          className="line-clamp-2 text-[21px] leading-[27px] font-semibold tracking-[-0.01em] @3xl:line-clamp-3 @3xl:text-[40px] @3xl:leading-[44px] @3xl:font-bold @3xl:tracking-[-0.035em]"
          lang={item.untranslated ? "mn" : undefined}
        >
          <Link
            href={`/news/${item.slug}`}
            className="group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4 after:absolute after:inset-0"
          >
            {item.title}
          </Link>
        </h3>
        <p className="line-clamp-2 text-[15px] leading-6 text-muted-foreground @3xl:line-clamp-3 @3xl:text-lg @3xl:leading-7">
          {item.excerpt}
        </p>
        <span
          aria-hidden="true"
          className="mt-1 hidden h-[42px] w-fit items-center gap-2 rounded-full border-[1.5px] border-foreground px-[18px] text-[15px] font-semibold @3xl:inline-flex"
        >
          {t("readMore")} <ArrowUpRight className="size-4" />
        </span>
      </div>
    </article>
  );
}
