import { cn } from "@/lib/utils";

/**
 * The club mark: three dots (from the logo), 22 × 12 px — the three children raising their
 * hands. Decorative (aria-hidden); nudged up 1 px to sit on the text's optical centre.
 */
export function ClubMark({ className }: { className?: string }) {
  return (
    <svg
      width="22"
      height="12"
      viewBox="0 0 22 12"
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0 -translate-y-px", className)}
    >
      <circle cx="4" cy="8" r="3" className="fill-mark-1" />
      <circle cx="11" cy="4" r="3" className="fill-mark-2" />
      <circle cx="18" cy="8" r="3" className="fill-mark-3" />
    </svg>
  );
}
