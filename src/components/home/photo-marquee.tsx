import { Link } from "@/i18n/navigation";
import type { GalleryImage } from "@/lib/types";

export type MarqueePhoto = GalleryImage & { albumSlug: string; albumTitle: string };

/**
 * «Бидний нэг жил зургаар»: two rows of the newest album photos moving in opposite directions
 * (55 s / 65 s), CSS only. Pauses on hover; static and swipeable on touch screens and under
 * reduced motion. Each photo opens its album; the second copy of each row (for the seamless
 * loop) is hidden from readers and skipped by the keyboard.
 */
export function PhotoMarquee({ photos }: { photos: MarqueePhoto[] }) {
  const rows = [photos, [...photos].reverse()];
  return (
    <div className="marquee flex flex-col gap-4">
      {rows.map((row, r) => (
        <div key={r} className="marquee-viewport">
          <ul className={r === 0 ? "marquee-row" : "marquee-row marquee-row-reverse"}>
            {[0, 1].map((copy) =>
              row.map((img) => (
                <li key={`${copy}-${img.id}`} aria-hidden={copy === 1 ? true : undefined}>
                  <Link
                    href={`/gallery/${img.albumSlug}`}
                    tabIndex={copy === 1 ? -1 : undefined}
                    title={img.albumTitle}
                    className="block rounded-2xl"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- R2 thumbnails, pre-sized on upload */}
                    <img
                      src={img.thumbUrl}
                      alt={copy === 1 ? "" : img.alt || img.albumTitle}
                      width={img.width}
                      height={img.height}
                      loading="lazy"
                      // Never ahead of the hero photo (the LCP) on a slow connection.
                      fetchPriority="low"
                      decoding="async"
                      className="h-[160px] w-auto rounded-2xl bg-surface-2 object-cover transition-opacity duration-150 hover:opacity-90 sm:h-[230px]"
                    />
                  </Link>
                </li>
              )),
            )}
          </ul>
        </div>
      ))}
    </div>
  );
}
