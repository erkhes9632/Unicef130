import { Search } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { HeaderAccount } from "@/components/auth/header-account";
import { HeaderCta } from "@/components/auth/header-cta";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { hasPublishedFaqs } from "@/lib/data/faq";
import { getRecruitmentState } from "@/lib/recruitment/data";
import { LocaleSwitcher } from "./locale-switcher";
import { MobileNav } from "./mobile-nav";
import { NavLinks } from "./nav-links";
import { ThemeToggle } from "./theme-toggle";

/**
 * Site header (design v3): sticky, translucent with blur, 76 px (64 on phones and tablets).
 * Logo mark + two-line name left, the menu centre (from 1024 px), right: search, language,
 * theme, the «Админ» pill for admins, then the avatar menu or «Нэвтрэх». Below 1024 px: theme
 * and the menu button (a Sheet with everything, incl. «Гишүүн болох» while membership is open).
 */
export async function SiteHeader() {
  const t = await getTranslations();
  const locale = (await getLocale()) as Locale;
  const [showFaq, recruitment] = await Promise.all([
    hasPublishedFaqs(),
    getRecruitmentState(locale),
  ]);
  const joinOpen = recruitment.phase === "open";
  // Role labels; the role itself is known only in the browser (cached page, see role-hint.ts).
  const ctaLabels = {
    join: t("Common.joinCta"),
    me: t("Auth.menuMe"),
    admin: t("Auth.adminButton"),
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/88 backdrop-blur-[14px] [view-transition-name:site-header] supports-[not(backdrop-filter:blur(1px))]:bg-background print:hidden">
      <div className="container-page flex h-16 min-w-0 items-center gap-3 lg:h-[76px]">
        {/* Logo mark + two lines of the club name; links to this locale's home page. */}
        <Link href="/" className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-xl">
          <BrandLogo
            variant="mark"
            locale="mn"
            alt=""
            height={40}
            priority
            className="lg:size-11"
          />
          <span className="text-sm leading-4 font-bold tracking-[-0.01em] lg:text-base lg:leading-[18px]">
            {t("Common.brandTop")}
            <br />
            <span className="text-link">{t("Common.brandBottom")}</span>
          </span>
          <span className="sr-only"> — {t("Nav.home")}</span>
        </Link>

        <nav aria-label={t("Nav.label")} className="mx-auto hidden lg:block">
          <NavLinks showFaq={showFaq} />
        </nav>

        <div className="ml-auto flex items-center gap-1.5 lg:ml-0">
          <Button
            asChild
            variant="ghost"
            size="icon"
            aria-label={t("Common.search")}
            className="hidden lg:inline-flex"
          >
            <Link href="/search" title={t("Common.search")}>
              <Search className="size-5" aria-hidden="true" />
            </Link>
          </Button>
          {/* Phones and tablets: the language switch is in the menu sheet. */}
          <LocaleSwitcher className="hidden lg:inline-flex" />
          <ThemeToggle />
          <HeaderCta labels={ctaLabels} className="ml-1.5 hidden lg:inline-flex" />
          <span className="hidden lg:contents">
            <HeaderAccount />
          </span>
          <MobileNav
            labels={{
              ...ctaLabels,
              admin: t("Auth.menuAdmin"),
              signIn: t("Auth.signIn"),
              signOut: t("Auth.signOut"),
              signedIn: t("Auth.signedIn"),
              application: t("Auth.menuApplication"),
              close: t("Common.close"),
              roles: {
                admin: t("Auth.roleAdmin"),
                member: t("Auth.roleMember"),
                applicant: t("Auth.roleApplicant"),
              },
            }}
            showFaq={showFaq}
            joinOpen={joinOpen}
          />
        </div>
      </div>
    </header>
  );
}
