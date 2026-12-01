import {
  BellRing,
  CalendarHeart,
  GraduationCap,
  HandHeart,
  type LucideIcon,
  Image as ImageIcon,
  Megaphone,
  Users,
} from "lucide-react";
import { responsiveSrc } from "@/lib/media/variants";
import { cn } from "@/lib/utils";
import { PriorityImg } from "./priority-img";

export const coverIcons = {
  activity: Megaphone,
  education: GraduationCap,
  charity: HandHeart,
  announcement: BellRing,
  event: CalendarHeart,
  members: Users,
} satisfies Record<string, LucideIcon>;
type CoverIcon = keyof typeof coverIcons;

/** Icon key for a category/direction (unknown → generic event icon). */
export function coverIconFor(key: string | null | undefined): CoverIcon {
  return key && key in coverIcons ? (key as CoverIcon) : "event";
}

/**
 * Cover image (responsive R2 photo). Until a real photo is uploaded: a surface-2 block with a
 * small image icon. Always fills its parent; the parent sets the size and the radius.
 */
export function CoverImage({
  src,
  alt,
  className,
  priority = false,
  sizes = "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw",
}: {
  src: string | null;
  alt: string;
  className?: string;
  priority?: boolean;
  /** Rendered width hint for the srcset (cards by default). */
  sizes?: string;
}) {
  if (src) {
    // Above the fold: a client component, so prefetches of this page don't preload it.
    const Img = priority ? PriorityImg : "img";
    // Phones (DPR 2.6–3) picked the 1600 px file (~490 KB) for the LCP image: 5.6 s on Slow 4G.
    // Capped at 60vw there, they get the 960 px file — still ~2.5× the CSS width.
    const hint = priority ? `(max-width: 639px) 60vw, ${sizes}` : sizes;
    return (
      <Img
        src={src}
        {...responsiveSrc(src, hint)}
        alt={alt}
        // Aspect ratio only (16:10; the box sets the real size). Small numbers on purpose: a
        // large intrinsic width would widen narrow grids on 320 px phones.
        width={160}
        height={100}
        loading={priority ? "eager" : "lazy"}
        // Cards below the fold never compete with the page's LCP image.
        fetchPriority={priority ? "high" : "low"}
        decoding="async"
        className={cn("size-full object-cover dark:brightness-[.92]", className)}
      />
    );
  }
  // No photo yet (design v3): a calm surface-2 block with a small image icon — never a broken
  // image. The parent sets the size and the radius.
  return (
    <div
      role="img"
      aria-label={alt}
      className={cn("flex size-full items-center justify-center bg-surface-2", className)}
    >
      <ImageIcon className="size-6 text-muted-foreground" aria-hidden="true" />
    </div>
  );
}
