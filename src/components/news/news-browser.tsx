"use client";

import { ChevronLeft, ChevronRight, Newspaper, Search } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { pickYear, YearChips, YearGroups, type YearLabels } from "@/components/common/year-groups";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUrlQuery } from "@/hooks/use-url-query";
import { cn } from "@/lib/utils";

export type NewsMeta = { id: string; category: string; sdgs: number[]; year: string };

type Labels = {
  filter: string;
  all: string;
  categories: Record<string, string>;
  clearFilter: string;
  empty: string;
  backToList: string;
  pagination: { label: string; previous: string; next: string; page: string };
  years: YearLabels;
  /** The search box on the filter row (a plain GET form to /search). */
  search: { action: string; label: string; placeholder: string };
};

/** Filter pill (design v3): 40 px, the selected one filled with the text colour. */
const chip = (active: boolean) =>
  cn(
    "inline-flex h-10 items-center rounded-full border border-border px-4 text-sm font-semibold whitespace-nowrap transition-colors duration-150 hover:border-foreground/40 pointer-coarse:h-11",
    active && "border-foreground bg-foreground text-background hover:border-foreground",
  );

/**
 * News list of a cached page: every card is rendered on the server once; the school year /
 * category / SDG / page filters (?year=, ?category=, ?sdg=, ?page=) are applied here and the
 * page is shown under one heading per school year (newest first; the posts arrive sorted by
 * date). Without JavaScript the first page of all posts is shown and the chips are links.
 */
export function NewsBrowser({
  items,
  cards,
  sdgBadges,
  categories,
  labels,
  pageSize,
}: {
  items: NewsMeta[];
  cards: Record<string, React.ReactNode>;
  /** One rendered SDG badge per goal used by a post (shown above a filtered list). */
  sdgBadges: Record<number, React.ReactNode>;
  categories: readonly string[];
  labels: Labels;
  pageSize: number;
}) {
  const { query, setQuery } = useUrlQuery();
  const years = [...new Set(items.map((i) => i.year))];
  const year = pickYear(query.get("year"), years);
  const category = categories.includes(query.get("category") ?? "") ? query.get("category")! : "";
  const sdg = Number(query.get("sdg")) || 0;
  const filtered = items.filter(
    (i) =>
      (!year || i.year === year) &&
      (!category || i.category === category) &&
      (!sdg || i.sdgs.includes(sdg)),
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(Math.max(1, Number(query.get("page")) || 1), pageCount);
  const shown = filtered.slice((page - 1) * pageSize, page * pageSize);
  const before = page > 1 ? filtered[(page - 1) * pageSize - 1] : undefined;
  // Current filters, for links that change one of them.
  const current = {
    year: year || undefined,
    category: category || undefined,
    sdg: sdg ? String(sdg) : undefined,
  };

  const go = (next: Record<string, string | undefined>) => (e: React.MouseEvent) => {
    e.preventDefault();
    setQuery(next);
    document.getElementById("news-list")?.scrollIntoView({ block: "start" });
  };
  const href = (next: Record<string, string | undefined>) => {
    const p = new URLSearchParams(
      Object.entries(next).filter((e): e is [string, string] => !!e[1]),
    );
    return p.size ? `?${p}` : "?";
  };

  return (
    <div id="news-list" className="scroll-mt-28">
      {/* Filter row: categories · school year · search (wraps on small screens). */}
      <div className="mb-8 flex flex-wrap items-center gap-x-3 gap-y-3">
        <nav
          aria-label={labels.filter}
          // Scrolls sideways on phones (the last chip is cut at the edge: "more this way").
          className="-mx-5 w-[calc(100%+2.5rem)] snap-x [scrollbar-width:none] overflow-x-auto px-5 py-1 sm:mx-0 sm:w-auto sm:px-0"
        >
          <ul className="flex w-max gap-2 sm:w-auto sm:flex-wrap [&>li]:snap-start">
            {["", ...categories].map((c) => (
              <li key={c || "all"}>
                <a
                  href={href({ year: current.year, category: c || undefined })}
                  onClick={go({ category: c || undefined, page: undefined, sdg: undefined })}
                  className={chip(category === c)}
                  aria-current={category === c ? "page" : undefined}
                >
                  {c ? labels.categories[c] : labels.all}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex flex-1 flex-wrap items-center gap-3 sm:justify-end">
          <YearChips
            years={years}
            active={year}
            labels={labels.years}
            onPick={(y) => go({ year: y || undefined, page: undefined })}
          />
          <form
            role="search"
            action={labels.search.action}
            className="relative min-w-0 flex-1 sm:max-w-60"
          >
            <label htmlFor="news-search" className="sr-only">
              {labels.search.label}
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <Input
              id="news-search"
              type="search"
              name="q"
              placeholder={labels.search.placeholder}
              className="h-10 rounded-full pl-9 pointer-coarse:h-11"
            />
          </form>
        </div>
      </div>

      {sdg > 0 && sdgBadges[sdg] && (
        <div className="mb-6 flex flex-wrap items-center gap-3">
          {sdgBadges[sdg]}
          <a
            href={href({ year: current.year, category: current.category })}
            onClick={go({ sdg: undefined, page: undefined })}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-link hover:underline"
          >
            {labels.clearFilter}
          </a>
        </div>
      )}

      {shown.length > 0 ? (
        <YearGroups
          items={shown}
          before={before}
          labels={labels.years}
          render={(list) => (
            <div className="grid gap-x-[18px] gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((i) => (
                <div
                  key={i.id}
                  // The newest story leads: wider (two columns, image beside the text).
                  className={cn(
                    "@container flex",
                    page === 1 && i.id === filtered[0]?.id && "sm:col-span-2 lg:col-span-3",
                  )}
                >
                  {cards[i.id]}
                </div>
              ))}
            </div>
          )}
        />
      ) : (
        <EmptyState icon={Newspaper} title={labels.empty}>
          <a
            href="?"
            onClick={go({ year: undefined, category: undefined, sdg: undefined, page: undefined })}
            className="inline-flex min-h-11 items-center font-semibold text-link hover:underline"
          >
            {labels.backToList}
          </a>
        </EmptyState>
      )}

      {pageCount > 1 && (
        <nav
          aria-label={labels.pagination.label}
          className="mt-10 flex items-center justify-center gap-1.5"
        >
          <Button
            variant="outline"
            size="icon"
            disabled={page <= 1}
            aria-label={labels.pagination.previous}
            onClick={go({ page: page > 2 ? String(page - 1) : undefined })}
          >
            <ChevronLeft />
          </Button>
          {Array.from({ length: pageCount }, (_, i) => i + 1).map((p) => (
            <Button
              key={p}
              asChild
              variant={p === page ? "default" : "ghost"}
              size="icon"
              className={cn(p === page && "pointer-events-none")}
            >
              <a
                href={href({ ...current, page: p > 1 ? String(p) : undefined })}
                onClick={go({ page: p > 1 ? String(p) : undefined })}
                aria-current={p === page ? "page" : undefined}
                aria-label={labels.pagination.page.replace("{page}", String(p))}
              >
                {p}
              </a>
            </Button>
          ))}
          <Button
            variant="outline"
            size="icon"
            disabled={page >= pageCount}
            aria-label={labels.pagination.next}
            onClick={go({ page: String(page + 1) })}
          >
            <ChevronRight />
          </Button>
        </nav>
      )}
    </div>
  );
}
