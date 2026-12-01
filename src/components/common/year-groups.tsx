"use client";

import { ChevronDown } from "lucide-react";
import { displayYear, groupByYear } from "@/lib/school-year";
import { cn } from "@/lib/utils";

export type YearLabels = {
  /** "Хичээлийн жил" (chip row name for screen readers) */
  label: string;
  /** "Бүгд" */
  all: string;
  /** "{year} хичээлийн жил" */
  heading: string;
  /** "{year} хичээлийн жил (үргэлжлэл)" — a year that started on the previous page */
  continued: string;
};

const fill = (template: string, year: string) => template.replace("{year}", displayYear(year));

/** The `?year=` value when it is one of `years`, else "" (= every year). */
export function pickYear(value: string | null, years: readonly string[]) {
  return value && years.includes(value) ? value : "";
}

const ALL = "all";

/**
 * School-year filter (?year=): «Бүгд» or one year. A native select styled like the shadcn Select
 * (public pages stay light: no popover library). Hidden when there is only one year.
 */
export function YearChips({
  years,
  active,
  labels,
  onPick,
  className,
}: {
  /** Years that have items, newest first. */
  years: readonly string[];
  active: string;
  labels: YearLabels;
  onPick: (year: string) => (e: React.MouseEvent) => void;
  className?: string;
}) {
  if (years.length < 2) return null;
  return (
    <span className={cn("relative inline-flex", className)}>
      <select
        aria-label={labels.label}
        value={active || ALL}
        onChange={(e) =>
          onPick(e.target.value === ALL ? "" : e.target.value)({
            preventDefault() {},
          } as unknown as React.MouseEvent)
        }
        className="h-10 min-w-40 appearance-none rounded-full border border-input bg-card pr-9 pl-4 text-base font-semibold transition-colors outline-none hover:border-foreground/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-coarse:h-11 pointer-fine:text-sm"
      >
        <option value={ALL}>{labels.all}</option>
        {years.map((y) => (
          <option key={y} value={y}>
            {fill(labels.heading, y)}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
    </span>
  );
}

/**
 * Items (already newest first) under one heading per school year. `before` = the item just
 * before this page, so a year that continues from the previous page says "(үргэлжлэл)" and a
 * heading never repeats on one page.
 */
export function YearGroups<T extends { id: string; year: string }>({
  items,
  before,
  labels,
  render,
  className,
  as: Heading = "h2",
}: {
  items: readonly T[];
  before?: T;
  labels: YearLabels;
  render: (list: T[]) => React.ReactNode;
  className?: string;
  /** Heading level (h3 under another section heading). */
  as?: "h2" | "h3";
}) {
  return (
    <div className={cn("space-y-10", className)}>
      {groupByYear(items, (i) => i.year).map((g, i) => (
        <section key={g.year} aria-labelledby={`year-${g.year}`}>
          <Heading
            id={`year-${g.year}`}
            className="mb-5 flex items-center gap-3 text-[26px] leading-8 font-bold"
          >
            <span>
              {fill(i === 0 && before?.year === g.year ? labels.continued : labels.heading, g.year)}
            </span>
            <span aria-hidden="true" className="h-px flex-1 bg-border" />
          </Heading>
          {render(g.items)}
        </section>
      ))}
    </div>
  );
}
