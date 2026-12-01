"use client";

import { Search as SearchIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { EmptyState } from "@/components/common/empty-state";
import { EventCard } from "@/components/events/event-card";
import { NewsCard } from "@/components/news/news-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUrlQuery } from "@/hooks/use-url-query";
import { Link } from "@/i18n/navigation";
import { displayYear } from "@/lib/school-year";
import {
  MAX_QUERY,
  MIN_QUERY,
  normalizeQuery,
  runSearch,
  type SearchIndex,
} from "@/lib/search/match";

/**
 * Search in the browser: the page is cached HTML (the same for every query) and the index is
 * one cached JSON file per language, so a search costs the Worker no rendering (Free plan).
 */
const loaded = new Map<string, Promise<SearchIndex>>();

/** Fetches the index once per page view; a failed load is forgotten so "Try again" refetches. */
function loadIndex(url: string) {
  let p = loaded.get(url);
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`search index ${r.status}`);
      return r.json() as Promise<SearchIndex>;
    });
    p.catch(() => loaded.delete(url));
    loaded.set(url, p);
  }
  return p;
}

/** Plain GET form (works as a link without JavaScript); with JavaScript it only updates `?q`. */
export function SearchForm({ action, indexUrl }: { action: string; indexUrl: string }) {
  const t = useTranslations("Search");
  const { query, setQuery } = useUrlQuery();
  const q = normalizeQuery(query.get("q"));
  return (
    <form
      role="search"
      action={action}
      className="flex max-w-xl gap-2 pt-2"
      onSubmit={(e) => {
        e.preventDefault();
        const value = new FormData(e.currentTarget).get("q");
        setQuery({ q: normalizeQuery(typeof value === "string" ? value : "") });
      }}
    >
      <label htmlFor="search-q" className="sr-only">
        {t("title")}
      </label>
      <Input
        // A new query in the address bar (back/forward) refills the field.
        key={q}
        id="search-q"
        name="q"
        type="search"
        defaultValue={q}
        placeholder={t("placeholder")}
        className="h-12 rounded-lg bg-background px-5 text-base"
        minLength={MIN_QUERY}
        maxLength={MAX_QUERY}
        required
        // Start loading the index while the visitor types.
        onFocus={() => void loadIndex(indexUrl).catch(() => {})}
      />
      <Button type="submit" size="lg">
        <SearchIcon /> <span className="sr-only sm:not-sr-only">{t("submit")}</span>
      </Button>
    </form>
  );
}

type IndexState = { url: string; index?: SearchIndex; failed?: boolean };

export function SearchResults({ indexUrl }: { indexUrl: string }) {
  const t = useTranslations("Search");
  const ty = useTranslations("SchoolYear");
  const { query } = useUrlQuery();
  const q = normalizeQuery(query.get("q"));
  const active = q.length >= MIN_QUERY;
  const [state, setState] = useState<IndexState>({ url: indexUrl });
  const [attempt, setAttempt] = useState(0);
  const index = state.url === indexUrl ? state.index : undefined;
  const failed = state.url === indexUrl && state.failed;

  useEffect(() => {
    if (!active || index) return;
    let alive = true;
    loadIndex(indexUrl).then(
      (i) => alive && setState({ url: indexUrl, index: i }),
      () => alive && setState({ url: indexUrl, failed: true }),
    );
    return () => {
      alive = false;
    };
  }, [active, index, indexUrl, attempt]);

  if (!active) return <p className="search-hint text-muted-foreground">{t("hint")}</p>;

  if (failed)
    return (
      <div role="alert" className="space-y-4">
        <p className="text-muted-foreground">{t("loadError")}</p>
        <Button
          variant="outline"
          onClick={() => {
            setState({ url: indexUrl });
            setAttempt((n) => n + 1);
          }}
        >
          {t("retry")}
        </Button>
      </div>
    );

  if (!index) return <ResultsSkeleton label={t("loading")} />;

  const { news, events, albums, faqs, about, total } = runSearch(index, q);
  const card = "block rounded-2xl bg-card p-5 ring-1 ring-border";

  if (total === 0)
    return (
      <EmptyState icon={SearchIcon} title={t("noResults", { query: q })} description={t("hint")} />
    );

  return (
    <div className="space-y-12">
      <p className="font-semibold" role="status">
        {t("results", { query: q, count: total })}
      </p>
      {news.length > 0 && (
        <section aria-labelledby="search-news">
          <h2 id="search-news" className="mb-4 text-2xl font-bold">
            {t("news")}
          </h2>
          <div className="reveal-group grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {news.map((n) => (
              <NewsCard key={n.id} item={n} showYear />
            ))}
          </div>
        </section>
      )}
      {events.length > 0 && (
        <section aria-labelledby="search-events">
          <h2 id="search-events" className="mb-4 text-2xl font-bold">
            {t("events")}
          </h2>
          <div className="reveal-group grid gap-4 md:grid-cols-2">
            {events.map((e) => (
              <EventCard key={e.id} item={e} showYear />
            ))}
          </div>
        </section>
      )}
      {albums.length > 0 && (
        <section aria-labelledby="search-albums">
          <h2 id="search-albums" className="mb-4 text-2xl font-bold">
            {t("albums")}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {albums.map((a) => (
              <li key={a.id}>
                <Link href={`/gallery/${a.slug}`} className={card}>
                  <span className="font-bold">{a.title}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {ty("label", { year: displayYear(a.schoolYear) })}
                  </span>
                  {a.description && (
                    <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">
                      {a.description}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {faqs.length > 0 && (
        <section aria-labelledby="search-faq">
          <h2 id="search-faq" className="mb-4 text-2xl font-bold">
            {t("faq")}
          </h2>
          <ul className="space-y-3">
            {faqs.map((f) => (
              <li key={f.id}>
                <Link href="/faq" className={card}>
                  <span className="font-bold">{f.question}</span>
                  <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">
                    {f.answer}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {about && (
        <section aria-labelledby="search-about">
          <h2 id="search-about" className="mb-4 text-2xl font-bold">
            {t("about")}
          </h2>
          <Link href="/about" className={card}>
            <span className="text-sm text-muted-foreground">{about}</span>
          </Link>
        </section>
      )}
    </div>
  );
}

/** Placeholder cards while the index loads (slow connections never see an empty page). */
function ResultsSkeleton({ label }: { label: string }) {
  const block = "rounded-2xl bg-surface-2 motion-safe:animate-pulse";
  return (
    <div role="status" aria-busy="true" className="space-y-6" data-testid="search-loading">
      <span className="sr-only">{label}</span>
      <div
        aria-hidden="true"
        className="h-6 w-48 rounded-full bg-surface-2 motion-safe:animate-pulse"
      />
      <div aria-hidden="true" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-3">
            <div className={`aspect-[16/11] ${block}`} />
            <div className="h-4 w-1/3 rounded-full bg-surface-2 motion-safe:animate-pulse" />
            <div className="h-5 w-5/6 rounded-full bg-surface-2 motion-safe:animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}
