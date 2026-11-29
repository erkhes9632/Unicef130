import { getLocale } from "next-intl/server";
import { categoryClasses } from "@/lib/category-colors";
import { formatDate } from "@/lib/dates/format";
import { cn } from "@/lib/utils";

/** Date block (design v3): big day over the month, on the category colour, 84 px, radius 20. */
export async function DateBadge({
  date,
  category,
  className,
}: {
  date: string;
  /** Club direction / news category (its colour); sky when unknown. */
  category?: string | null;
  className?: string;
}) {
  const locale = await getLocale();
  const d = new Date(date);
  return (
    <div
      className={cn(
        "flex size-[84px] shrink-0 flex-col items-center justify-center rounded-xl text-center text-on-accent",
        categoryClasses(category).fill,
        className,
      )}
    >
      <span className="text-[30px] leading-[30px] font-bold tabular-nums">
        {formatDate(locale, d, "day")}
      </span>
      <span className="mt-1 text-xs font-semibold">{formatDate(locale, d, "monthShort")}</span>
    </div>
  );
}
