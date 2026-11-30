/**
 * Which news post the home page hero shows (pure; used by the home page and the admin panel).
 *
 * 1. A post pinned with «Нүүрэнд тогтоох» (`featured`) — the most recently pinned one (its last
 *    save; the admin panel lists every other pin so it can be cancelled).
 * 2. Otherwise the newest post — so a new post replaces the hero as soon as it is published.
 *
 * Only published posts whose date has passed are passed in (`listAllNews`), and only posts with
 * an uploaded cover photo qualify: the hero is a photo. No qualifying post → null (the page
 * shows its fallback line).
 */
export type HeroCandidate = {
  coverUrl: string | null;
  featured: boolean;
  /** ISO time the post was pinned (its last save), null when not pinned. */
  featuredAt: string | null;
  publishedAt: string;
};

export type HeroPick<T> = { item: T; reason: "pinned" | "newest" };

/** Only uploaded photos (R2 or https), never placeholders. */
export const isUploadedPhoto = (src: string | null | undefined): src is string =>
  !!src && (src.startsWith("/media/") || src.startsWith("https://"));

const time = (iso: string | null) => (iso ? Date.parse(iso) : 0);

export function pickHomeHero<T extends HeroCandidate>(posts: readonly T[]): HeroPick<T> | null {
  const withPhoto = posts.filter((p) => isUploadedPhoto(p.coverUrl));
  const pinned = withPhoto
    .filter((p) => p.featured)
    .sort(
      (a, b) =>
        time(b.featuredAt) - time(a.featuredAt) || time(b.publishedAt) - time(a.publishedAt),
    )[0];
  if (pinned) return { item: pinned, reason: "pinned" };
  const newest = [...withPhoto].sort((a, b) => time(b.publishedAt) - time(a.publishedAt))[0];
  return newest ? { item: newest, reason: "newest" } : null;
}
