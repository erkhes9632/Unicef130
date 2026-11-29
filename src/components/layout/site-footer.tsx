import { Mail, MapPin } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { BrandLogo } from "@/components/brand/brand-logo";
import { SocialIcon } from "@/components/brand/social-icon";
import { SocialLinks } from "@/components/brand/social-links";
import { CopyButton } from "@/components/common/copy-button";
import { EmailText } from "@/components/common/email-text";
import { mainNav } from "@/config/site";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getClubNames } from "@/lib/branding";
import { hasPublishedFaqs } from "@/lib/data/faq";
import { pick } from "@/lib/data/localize";
import { getSiteSettings, publicContact } from "@/lib/data/settings";
import { ubParts } from "@/lib/dates/ub-time";
import { cn } from "@/lib/utils";

const LINK =
  "inline-flex min-h-11 min-w-11 items-center text-footer-muted hover:text-footer-foreground hover:underline underline-offset-4";

export async function SiteFooter() {
  const t = await getTranslations();
  const locale = (await getLocale()) as Locale;
  const { contact, socials, club } = await getSiteSettings();
  const info = publicContact(locale, contact);
  const about = pick(locale, club.description, club.descriptionEn) || t("Footer.about");
  // Ulaanbaatar year (the Worker runs in UTC: 1 January starts 8 hours earlier here).
  const { year } = ubParts(new Date());
  const { name: clubName } = await getClubNames(locale);
  const showFaq = await hasPublishedFaqs();
  const icon = "size-[18px] text-footer-muted";
  // One row per channel: icon column + text column on one grid, links as large as the text.
  const contactLink =
    "inline-flex min-h-11 min-w-0 items-center text-footer-foreground underline-offset-4 hover:underline rounded-sm";

  return (
    // Always dark (design v3): light text on the footer colour in both themes.
    <footer className="relative mt-12 overflow-hidden bg-footer text-[15px] leading-7 text-footer-muted print:hidden">
      <div className="container-page grid gap-10 pt-16 pb-10 sm:grid-cols-2 lg:grid-cols-[2fr_1.3fr_1fr_1.6fr] lg:gap-8">
        <div className="space-y-4">
          {/* The club name is visible next to the logo, so the logo itself is decorative. */}
          <div className="flex items-center gap-2.5">
            <BrandLogo variant="mark" locale="mn" alt="" height={44} tone="dark" />
            <p className="text-base leading-[18px] font-bold text-footer-foreground">
              {t("Common.brandTop")}
              <br />
              <span className="text-footer-link">{t("Common.brandBottom")}</span>
              <span className="sr-only"> — {clubName}</span>
            </p>
          </div>
          <p className="max-w-xs">{about}</p>
          {socials.length > 0 && (
            <div>
              <h2 className="sr-only">{t("Footer.follow")}</h2>
              <SocialLinks socials={socials} variant="icons" />
            </div>
          )}
        </div>

        <nav aria-label={t("Footer.explore")}>
          <h2 className="mb-1 text-[15px] font-bold text-footer-foreground">
            {t("Footer.explore")}
          </h2>
          <ul className="grid grid-cols-2 gap-x-4">
            {mainNav
              .filter((item) => !["support", "faq"].includes(item.key))
              .map((item) => (
                <li key={item.key}>
                  <Link href={item.href} className={LINK}>
                    {t(`Nav.${item.key}`)}
                  </Link>
                </li>
              ))}
          </ul>
        </nav>

        <nav aria-label={t("Footer.getInvolved")}>
          <h2 className="mb-1 text-[15px] font-bold text-footer-foreground">
            {t("Footer.getInvolved")}
          </h2>
          <ul>
            <li>
              <Link href="/join" className={cn(LINK, "font-semibold text-footer-foreground")}>
                {t("Nav.join")} →
              </Link>
            </li>
            <li>
              <Link href="/support" className={cn(LINK, "font-semibold text-footer-foreground")}>
                {t("Nav.support")} →
              </Link>
            </li>
            {showFaq && (
              <li>
                <Link href="/faq" className={LINK}>
                  {t("Nav.faq")}
                </Link>
              </li>
            )}
          </ul>
        </nav>

        <div id="contact" className="scroll-mt-24">
          <h2 className="mb-1 text-[15px] font-bold text-footer-foreground">
            {t("Footer.contact")}
          </h2>
          <ul className="grid grid-cols-[18px_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1">
            <li className="contents">
              {/* Aligned with the first line when the address wraps. */}
              <MapPin className={cn(icon, "mt-1.5 self-start")} aria-hidden="true" />
              <span className="py-1 text-pretty">{info.address || t("Footer.schoolPlace")}</span>
            </li>
            {info.email && (
              <li className="contents">
                <Mail className={icon} aria-hidden="true" />
                <span className="flex min-w-0 items-center gap-1">
                  <a href={`mailto:${info.email}`} className={contactLink}>
                    <EmailText value={info.email} />
                  </a>
                  <CopyButton
                    value={info.email}
                    label={t("Footer.copyEmail")}
                    copied={t("Footer.copied")}
                    className="-my-1 text-footer-muted hover:bg-footer-foreground/10 hover:text-footer-foreground"
                  />
                </span>
              </li>
            )}
            {info.instagram && (
              <li className="contents">
                <SocialIcon platform="instagram" className={icon} />
                <a
                  href={info.instagram.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={contactLink}
                >
                  <EmailText value={info.instagram.handle} />
                  <span className="sr-only"> (Instagram, {t("Common.newTab")})</span>
                </a>
              </li>
            )}
          </ul>
        </div>
      </div>

      <div className="container-page">
        <div className="flex flex-col gap-2 border-t border-footer-foreground/12 py-[18px] text-[13px] leading-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <p>
            {t("Footer.rights", { year, name: clubName })} <span aria-hidden="true">·</span>{" "}
            <Link
              href="/privacy"
              className="underline-offset-4 hover:text-footer-foreground hover:underline"
            >
              {t("Footer.privacy")}
            </Link>
          </p>
          <p>{t("Footer.disclaimer")}</p>
        </div>
      </div>
    </footer>
  );
}
