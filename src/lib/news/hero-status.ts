import "server-only";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { news } from "@/db/schema";
import { listAllNews } from "@/lib/data/news";
import { logger } from "@/lib/logger";
import { pickHomeHero } from "./hero";

export type HomeHeroStatus = {
  /** What the home page hero shows now (null: no published post with a photo). */
  current: { id: string; slug: string; title: string; reason: "pinned" | "newest" } | null;
  /** Pinned posts that do not show (draft, scheduled, no photo, or an older pin). */
  otherPins: { id: string; title: string }[];
};

/** For the admin dashboard and news list: the hero post and every other pin. */
export async function getHomeHeroStatus(): Promise<HomeHeroStatus> {
  try {
    const [posts, pins] = await Promise.all([
      listAllNews("mn"),
      (await getDb())
        .select({ id: news.id, title: news.title })
        .from(news)
        .where(eq(news.featured, true))
        .orderBy(desc(news.updatedAt)),
    ]);
    const hero = pickHomeHero(posts);
    const current = hero
      ? {
          id: hero.item.id,
          slug: hero.item.slug,
          title: hero.item.title,
          reason: hero.reason,
        }
      : null;
    return { current, otherPins: pins.filter((p) => p.id !== current?.id) };
  } catch (err) {
    logger.error("news", "home hero status failed", err);
    return { current: null, otherPins: [] };
  }
}
