"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatDate, formatNumber } from "@/lib/dates/format";
import type { StatsResponse } from "@/lib/stats/types";
import { cn } from "@/lib/utils";

type State = { status: "loading" } | { status: "ready"; data: StatsResponse } | { status: "error" };

/** Friendly names for the most viewed page (others show their address). */
const PAGE_NAMES: Record<string, string> = {
  "/": "Нүүр",
  "/about": "Бидний тухай",
  "/news": "Мэдээ",
  "/events": "Арга хэмжээ",
  "/gallery": "Зургийн цомог",
  "/members": "Гишүүд",
  "/impact": "Үр дүн",
  "/support": "Дэмжих",
  "/join": "Гишүүн болох",
};

/**
 * «Энэ долоо хоногт»: visitors and page views of the last 7 days from the existing Cloudflare
 * Web Analytics endpoint, a 7-day bar chart (sky; today yellow), the change against the week
 * before and the most viewed page. Not configured → one friendly line instead of numbers.
 */
export function WeekTraffic() {
  const [state, setState] = useState<State>({ status: "loading" });
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/admin/stats?period=7d", { signal: ctrl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<StatsResponse>) : Promise.reject(new Error())))
      .then((data) => setState({ status: "ready", data }))
      .catch(() => !ctrl.signal.aborted && setState({ status: "error" }));
    return () => ctrl.abort();
  }, []);

  const header = (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="text-base font-semibold">Энэ долоо хоногт</h2>
      <Link
        href="/admin/statistics"
        className="tap-target text-sm font-semibold text-link hover:underline"
      >
        Статистик →
      </Link>
    </div>
  );

  if (state.status === "loading")
    return (
      <div className="flex flex-col gap-3.5" aria-busy="true">
        {header}
        <div className="h-[180px] animate-pulse rounded-xl bg-surface-1" />
      </div>
    );
  const traffic = state.status === "ready" ? state.data.traffic : null;
  if (!traffic)
    return (
      <div className="flex flex-col gap-3.5">
        {header}
        <p className="text-sm text-muted-foreground">
          Зочдын статистик холбогдоогүй байна (Cloudflare Web Analytics). Холбогдвол энд харагдана.
        </p>
      </div>
    );

  const days = traffic.series.slice(-7);
  const max = Math.max(1, ...days.map((d) => d.views));
  const prev = traffic.prevTotals.visits;
  const change = prev > 0 ? Math.round(((traffic.totals.visits - prev) / prev) * 100) : null;
  const top = traffic.pages[0];

  return (
    <div className="flex flex-col gap-3.5">
      {header}
      <dl className="flex gap-7">
        <div>
          <dd className="text-[34px] leading-10 font-bold tracking-[-0.03em] tabular-nums">
            {formatNumber(traffic.totals.visits)}
          </dd>
          <dt className="text-[13px] text-muted-foreground">зочин</dt>
        </div>
        <div>
          <dd className="text-[34px] leading-10 font-bold tracking-[-0.03em] tabular-nums">
            {formatNumber(traffic.totals.views)}
          </dd>
          <dt className="text-[13px] text-muted-foreground">хуудас үзсэн</dt>
        </div>
      </dl>
      <ol
        aria-label="Сүүлийн 7 хоногийн хуудас үзэлт"
        className="grid h-[110px] grid-cols-7 items-end gap-2"
      >
        {days.map((d, i) => {
          const today = i === days.length - 1;
          return (
            <li key={d.key} className="flex h-full flex-col items-center justify-end gap-1.5">
              <span
                title={`${d.key}: ${formatNumber(d.views)}`}
                className={cn("w-full rounded-[6px]", today ? "bg-yellow" : "bg-sky")}
                style={{ height: `${Math.max(3, (d.views / max) * 84)}px` }}
              />
              <span className="text-[11px] text-muted-foreground">
                {formatDate("mn", `${d.key}T12:00:00+08:00`, "weekdayShort")}
              </span>
              <span className="sr-only">
                {formatNumber(d.views)} үзэлт{today ? " (өнөөдөр)" : ""}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="text-[13px] text-muted-foreground">
        {change !== null && (
          <>
            Өнгөрсөн долоо хоногоос{" "}
            <b className={cn("font-semibold", change >= 0 ? "text-success" : "text-destructive")}>
              {change >= 0 ? "+" : ""}
              {change}%
            </b>
          </>
        )}
        {change !== null && top && " · "}
        {top && <>Хамгийн их үзсэн: «{PAGE_NAMES[top.path] ?? top.path}»</>}
      </p>
    </div>
  );
}
