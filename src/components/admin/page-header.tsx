import { ClubMark } from "@/components/brand/club-mark";

/**
 * Admin page header: eyebrow (club mark + a short label, default «Удирдлага»), H1 and the page's
 * actions on the right.
 */
export function AdminPageHeader({
  title,
  description,
  actions,
  eyebrow = "Удирдлага",
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-col gap-2">
        <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <ClubMark />
          {eyebrow}
        </p>
        <h1 className="text-[30px] leading-9 font-bold tracking-[-0.035em] sm:text-[40px] sm:leading-[44px]">
          {title}
        </h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && (
        <div className="flex flex-wrap gap-2.5 sm:shrink-0 sm:flex-nowrap">{actions}</div>
      )}
    </div>
  );
}
