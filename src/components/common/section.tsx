import { ClubMark } from "@/components/brand/club-mark";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const surfaces = {
  base: "",
  tint: "bg-surface-2",
  card: "border-y bg-card",
} as const;

/**
 * Page section with the standard vertical rhythm (`.section-y` in globals.css: 56 px phones,
 * 72 px tablets, 96 px desktops). `surface` alternates the background so consecutive sections
 * don't run together: base (page), tint (cream / charcoal band), card. Two base sections in a
 * row share one gap instead of doubling it.
 */
export function Section({
  className,
  children,
  surface = "base",
  ...props
}: React.ComponentProps<"section"> & { surface?: keyof typeof surfaces }) {
  return (
    <section
      data-surface={surface}
      className={cn("section-y", surfaces[surface], className)}
      {...props}
    >
      <div className="container-page">{children}</div>
    </section>
  );
}

export type Tone = "blue" | "purple" | "orange";

/** Eyebrow: a soft pill with the club mark and a short sentence-case label. */
export function Eyebrow({
  className,
  children,
}: {
  /** Kept for callers; v3 eyebrows are neutral pills. */
  color?: Tone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-2 rounded-full bg-surface-1 px-3.5 py-[7px] text-sm leading-5 font-medium",
        className,
      )}
    >
      <ClubMark />
      {children}
    </span>
  );
}

/**
 * Section heading (design v3): a two-tone H2 — line 1 in the text colour, line 2 (`dim`) in the
 * dim grey — with an optional action on the right.
 */
export function SectionHeading({
  id,
  eyebrow,
  title,
  dim,
  description,
  action,
  align = "left",
  as: Heading = "h2",
  className,
}: {
  /** Heading id (for aria-labelledby). */
  id?: string;
  eyebrow?: string;
  eyebrowColor?: Tone;
  title: string;
  /** Second, dim line of the heading. */
  dim?: string;
  description?: string;
  action?: React.ReactNode;
  align?: "left" | "center";
  as?: "h1" | "h2";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "reveal mb-8 flex flex-col gap-5",
        align === "center" && "items-center text-center",
        action && align === "left" && "sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className={cn("flex max-w-3xl flex-col gap-4", align === "center" && "mx-auto")}>
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <Heading id={id} className="type-h2">
          {title}
          {dim && (
            <>
              <br />
              <span className="text-dim">{dim}</span>
            </>
          )}
        </Heading>
        {description && <p className="text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/** Tertiary action: a text link with a 4 px / 1 px underline (used for "Бүгдийг харах →"). */
export function TextLink({
  href,
  children,
  className,
}: {
  href: React.ComponentProps<typeof Link>["href"];
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-link underline decoration-1 underline-offset-4 hover:decoration-2",
        className,
      )}
    >
      {children}
    </Link>
  );
}
