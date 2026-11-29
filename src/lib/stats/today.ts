import "server-only";

const DAY = 86_400_000;

export type TodayFacts = {
  applications: { count: number; oldestAt: number | null; latest: { id: string; name: string }[] };
  drafts: { count: number; titles: string[] };
  faq: { total: number; published: number };
  upcoming: { count: number; first: { id: string; title: string; startsAt: number } | null };
  recruitmentOpen: boolean;
  latestNews: {
    id: string;
    title: string;
    category: string;
    status: "draft" | "published";
    publishedAt: number | null;
    coverUrl: string | null;
  }[];
};

/**
 * Facts for the admin «Өнөөдөр» page in ONE D1 batch (indexed counts and a handful of rows):
 * pending applications (+ the oldest), news drafts, FAQ drafts, activities in the next 7 days,
 * whether membership is open, and the latest news of any status.
 */
export async function todayFacts(db: D1Database, now: number): Promise<TodayFacts> {
  const [apps, appRows, drafts, faq, upcoming, period, latest] = await db.batch<
    Record<string, unknown>
  >([
    db.prepare(`SELECT count(*) n, min(created_at) o FROM applications WHERE status = 'new'`),
    db.prepare(
      `SELECT id, full_name FROM applications WHERE status = 'new' ORDER BY created_at DESC LIMIT 5`,
    ),
    db.prepare(`SELECT title FROM news WHERE status = 'draft' ORDER BY updated_at DESC LIMIT 3`),
    db.prepare(`SELECT count(*) n, coalesce(sum(published), 0) p FROM faqs`),
    db
      .prepare(
        `SELECT id, title, starts_at FROM events WHERE published = 1 AND starts_at >= ? AND starts_at < ? ORDER BY starts_at`,
      )
      .bind(now, now + 7 * DAY),
    db
      .prepare(`SELECT 1 x FROM recruitment_periods WHERE opens_at <= ? AND closes_at > ? LIMIT 1`)
      .bind(now, now),
    db.prepare(
      `SELECT id, title, category, status, published_at, cover_url FROM news ORDER BY coalesce(published_at, updated_at) DESC LIMIT 5`,
    ),
  ]);
  const one = (r: typeof apps) => r?.results[0] ?? {};
  const draftCount = await db
    .prepare(`SELECT count(*) n FROM news WHERE status = 'draft'`)
    .first<{ n: number }>();
  const up = upcoming?.results ?? [];
  return {
    applications: {
      count: Number(one(apps).n ?? 0),
      oldestAt: one(apps).o == null ? null : Number(one(apps).o),
      latest: (appRows?.results ?? []).map((r) => ({
        id: String(r.id),
        name: String(r.full_name),
      })),
    },
    drafts: {
      count: Number(draftCount?.n ?? 0),
      titles: (drafts?.results ?? []).map((r) => String(r.title)),
    },
    faq: { total: Number(one(faq).n ?? 0), published: Number(one(faq).p ?? 0) },
    upcoming: {
      count: up.length,
      first: up[0]
        ? { id: String(up[0].id), title: String(up[0].title), startsAt: Number(up[0].starts_at) }
        : null,
    },
    recruitmentOpen: (period?.results.length ?? 0) > 0,
    latestNews: (latest?.results ?? []).map((r) => ({
      id: String(r.id),
      title: String(r.title),
      category: String(r.category),
      status: r.status === "published" ? "published" : "draft",
      publishedAt: r.published_at == null ? null : Number(r.published_at),
      coverUrl: typeof r.cover_url === "string" && r.cover_url ? r.cover_url : null,
    })),
  };
}
