import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { Tone } from "./section";

/**
 * Page header for inner pages (design v3): breadcrumb («Нүүр / <section>»), H1 and lead.
 * `eyebrow` names the section in the breadcrumb.
 */
export async function PageHero({
  eyebrow,
  title,
  description,
  children,
  className,
}: {
  eyebrow?: string;
  /** Kept for callers (v3 page headers have no eyebrow pill). */
  eyebrowColor?: Tone;
  title: string;
  description?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const t = await getTranslations("Nav");
  return (
    <div className={className}>
      <div className="container-page pt-14 pb-6">
        <nav aria-label={t("breadcrumb")} className="mb-3.5 text-sm text-muted-foreground">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link
                href="/"
                className="tap-target rounded-sm hover:text-foreground hover:underline"
              >
                {t("home")}
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="text-foreground">
              {eyebrow ?? title}
            </li>
          </ol>
        </nav>
        <div className="flex max-w-3xl flex-col gap-4">
          <h1 className="type-h1">{title}</h1>
          {description && (
            <p className="max-w-[640px] type-lead text-muted-foreground">{description}</p>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}
