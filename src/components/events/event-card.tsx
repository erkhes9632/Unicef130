import { ArrowUpRight, Clock, MapPin } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { UntranslatedBadge } from "@/components/common/untranslated-badge";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { categoryClasses } from "@/lib/category-colors";
import type { EventItem } from "@/lib/data/events";
import { formatDateRange, formatTimeRange } from "@/lib/dates/format";
import { isUpcoming } from "@/lib/dates/ub-time";
import { displayYear } from "@/lib/school-year";
import { cn } from "@/lib/utils";
import { DateBadge } from "./date-badge";

/** Fields a card shows (the search index sends only these to the browser). */
export type EventCardItem = Pick<
  EventItem,
  | "id"
  | "slug"
  | "title"
  | "summary"
  | "location"
  | "startsAt"
  | "endsAt"
  | "allDay"
  | "direction"
  | "year"
  | "untranslated"
>;

/** Hooks, not `await`: the same card renders on the server and in the search results. */
export function EventCard({
  item,
  showYear = false,
}: {
  item: EventCardItem;
  /** Small school-year label (lists not grouped by year, e.g. search results). */
  showYear?: boolean;
}) {
  const t = useTranslations("Events");
  const tn = useTranslations("News");
  const ty = useTranslations("SchoolYear");
  const locale = useLocale();
  const past = !isUpcoming(item);
  const time = item.allDay
    ? item.endsAt
      ? formatDateRange(locale, item.startsAt, item.endsAt)
      : null
    : formatTimeRange(locale, item.startsAt, item.endsAt);

  return (
    <article className="group relative flex items-center gap-5 rounded-xl border hover-lift border-border bg-card p-[22px]">
      <DateBadge date={item.startsAt} category={item.direction} className="max-sm:size-16" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          {item.direction && (
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-semibold",
                categoryClasses(item.direction).tag,
              )}
            >
              {tn(`categories.${item.direction}`)}
            </span>
          )}
          {past && <Badge variant="outline">{t("pastBadge")}</Badge>}
          {item.untranslated && <UntranslatedBadge />}
        </div>
        <h3
          className="line-clamp-2 text-xl leading-7 font-semibold tracking-[-0.01em]"
          lang={item.untranslated ? "mn" : undefined}
        >
          <Link
            href={`/events/${item.slug}`}
            className="group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4 after:absolute after:inset-0"
          >
            {item.title}
          </Link>
        </h3>
        {item.summary && (
          <p className="line-clamp-2 text-[15px] leading-6 text-muted-foreground">{item.summary}</p>
        )}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {time && (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-4" aria-hidden="true" />
              {time}
            </span>
          )}
          {item.location && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-4" aria-hidden="true" />
              {item.location}
            </span>
          )}
          {showYear && <span>{ty("label", { year: displayYear(item.year) })}</span>}
        </div>
      </div>
      <span
        aria-hidden="true"
        className="hidden size-10 shrink-0 items-center justify-center rounded-full bg-foreground text-background sm:flex"
      >
        <ArrowUpRight className="size-[18px]" />
      </span>
    </article>
  );
}
