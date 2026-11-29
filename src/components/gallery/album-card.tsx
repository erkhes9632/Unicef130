import { Images } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { CoverImage } from "@/components/common/cover-image";
import { Link } from "@/i18n/navigation";
import type { AlbumItem } from "@/lib/data/gallery";
import { formatDate, fromIsoDate } from "@/lib/dates/format";

export async function AlbumCard({ album, priority }: { album: AlbumItem; priority?: boolean }) {
  const t = await getTranslations("Gallery");
  const locale = await getLocale();

  return (
    <article className="group relative flex flex-col gap-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-surface-2">
        <CoverImage src={album.coverUrl} alt={album.title} priority={priority} />
        <span className="absolute bottom-3.5 left-3.5 inline-flex items-center gap-2 rounded-full bg-background px-3.5 py-[7px] text-sm font-medium tabular-nums">
          <Images className="size-4" aria-hidden="true" />
          {t("photos", { count: album.imageCount })}
        </span>
      </div>
      <div className="space-y-1">
        <h3 className="line-clamp-2 text-[21px] leading-[27px] font-semibold tracking-[-0.01em]">
          <Link
            href={`/gallery/${album.slug}`}
            className="group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4 after:absolute after:inset-0"
          >
            {album.title}
          </Link>
        </h3>
        <p className="text-sm text-muted-foreground tabular-nums">
          <time dateTime={album.date}>
            {formatDate(locale, fromIsoDate(album.date), "numeric")}
          </time>
        </p>
      </div>
    </article>
  );
}
