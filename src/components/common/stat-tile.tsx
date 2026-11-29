import type { LucideIcon } from "lucide-react";
import { CountUp } from "@/components/common/count-up";
import { cn } from "@/lib/utils";

const tones = {
  primary: "bg-sky text-on-accent",
  neutral: "bg-surface-2 text-foreground",
  accent: "bg-yellow text-on-accent",
  /** On the blue band: a light icon tile, the label in the band's text colour. */
  onPrimary: "bg-primary-foreground/15 text-primary-foreground",
} as const;
export type StatTone = keyof typeof tones;

/**
 * One headline number: icon + value (counts up once, final value server-rendered, tabular
 * figures, width reserved — no layout shift) + a short label.
 */
export function StatTile({
  icon: Icon,
  value,
  label,
  tone = "primary",
  className,
}: {
  icon: LucideIcon;
  value: string;
  label: string;
  tone?: StatTone;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3.5 sm:gap-4", className)}>
      <span
        aria-hidden="true"
        className={cn("flex size-12 shrink-0 items-center justify-center rounded-2xl", tones[tone])}
      >
        <Icon className="size-6" />
      </span>
      <div className="min-w-0">
        <p className="font-heading text-[clamp(1.6rem,1.3rem+1.2vw,2.25rem)] leading-none font-bold tabular-nums">
          <CountUp value={value} />
        </p>
        <p
          className={cn(
            "mt-1.5 text-sm leading-snug",
            tone === "onPrimary" ? "opacity-85" : "text-muted-foreground",
          )}
        >
          {label}
        </p>
      </div>
    </div>
  );
}
