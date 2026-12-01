"use client";

import { ArrowRight, FileText, LogIn, LogOut, Search, ShieldCheck, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { ctaKind } from "@/components/auth/header-cta";
import { useHeaderSession } from "@/components/auth/use-header-session";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { LocaleChoice } from "./locale-switcher";
import { MobileNavLinks } from "./nav-links";
import { ThemeChoice } from "./theme-toggle";

/** Labels rendered on the server (the drawer only receives the client namespaces). */
export type DrawerLabels = {
  join: string;
  me: string;
  admin: string;
  signIn: string;
  signOut: string;
  signedIn: string;
  application: string;
  close: string;
  roles: { admin: string; member: string; applicant: string };
};

/** One style for every secondary button in the drawer: a 1 px border, no heavier "selected" look. */
export const drawerButton =
  "w-full justify-start border border-border bg-background font-semibold text-foreground hover:bg-surface-1";

/**
 * The drawer itself (Radix dialog: focus trap, scroll lock, Escape and outside click close it,
 * focus goes back to the menu button). Loaded the first time the menu opens, so pages don't ship
 * it up front. Opening focuses the panel itself, so no button shows a focus ring until the
 * keyboard moves.
 */
export function MobileNavDrawer({
  open,
  onOpenChange,
  returnFocus,
  labels,
  showFaq,
  joinOpen,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Focus goes back to the menu button when the drawer closes. */
  returnFocus: () => void;
  labels: DrawerLabels;
  showFaq: boolean;
  /** «Гишүүн болох» only while membership is open. */
  joinOpen: boolean;
}) {
  const t = useTranslations();
  const { signedIn, role } = useHeaderSession();
  const kind = ctaKind(signedIn, role);
  const close = () => onOpenChange(false);
  const panel = useRef<HTMLDivElement>(null);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        ref={panel}
        data-testid="mobile-menu"
        closeLabel={labels.close}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          panel.current?.focus();
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          returnFocus();
        }}
        side="right"
        className="w-[min(22rem,calc(100vw-2.5rem))] gap-0 overflow-y-auto overscroll-contain pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] duration-300 ease-out outline-none motion-reduce:animate-none data-[side=right]:sm:max-w-[22rem] data-[side=right]:data-open:slide-in-from-right data-closed:duration-200 data-[side=right]:data-closed:slide-out-to-right"
      >
        <SheetHeader className="pr-16">
          <SheetTitle className="font-heading text-lg font-bold">{t("Common.clubName")}</SheetTitle>
          <SheetDescription>{t("Common.brandPair")}</SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-2 px-4 pb-3">
          {signedIn ? (
            <>
              <div className="flex items-center gap-3 rounded-lg bg-surface-1 px-3 py-2.5">
                <span
                  aria-hidden="true"
                  className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-background text-link"
                >
                  <UserRound className="size-5" />
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block text-sm font-semibold">{labels.signedIn}</span>
                  {role && (
                    <span className="block truncate text-sm text-muted-foreground">
                      {labels.roles[role]}
                    </span>
                  )}
                </span>
              </div>
              {kind === "admin" && (
                <Button asChild variant="ghost" className={drawerButton}>
                  {/* Full page load: /admin needs the account-area CSP (lib/auth/account-paths.ts). */}
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- intentional full page load */}
                  <a href="/admin" onClick={close}>
                    <ShieldCheck aria-hidden="true" /> {labels.admin}
                  </a>
                </Button>
              )}
              {kind === "join" ? (
                <Button asChild variant="ghost" className={drawerButton}>
                  <Link href="/join" onClick={close}>
                    <FileText aria-hidden="true" /> {labels.application}
                  </Link>
                </Button>
              ) : (
                <Button asChild variant="ghost" className={drawerButton}>
                  <Link href="/me" onClick={close}>
                    <UserRound aria-hidden="true" /> {labels.me}
                  </Link>
                </Button>
              )}
              <Button asChild variant="ghost" className={cn(drawerButton, "text-muted-foreground")}>
                <Link href="/sign-out" onClick={close}>
                  <LogOut aria-hidden="true" /> {labels.signOut}
                </Link>
              </Button>
            </>
          ) : (
            <div className="grid gap-2">
              <Button asChild variant="ink" className="w-full">
                <Link href="/sign-in" onClick={close}>
                  <LogIn aria-hidden="true" /> {labels.signIn}
                </Link>
              </Button>
              {joinOpen && (
                <Button asChild variant="yellow" className="w-full">
                  <Link href="/join" onClick={close}>
                    {labels.join}
                    <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
              )}
            </div>
          )}
        </div>

        <nav aria-label={t("Nav.label")} className="border-t px-2 py-3">
          <MobileNavLinks onNavigate={close} showFaq={showFaq} />
        </nav>

        <div className="mt-auto space-y-2 border-t p-4">
          <div className="grid grid-cols-2 gap-2">
            <Button asChild variant="ghost" className={drawerButton}>
              <Link href="/search" onClick={close}>
                <Search aria-hidden="true" /> {t("Common.search")}
              </Link>
            </Button>
            <LocaleChoice className={drawerButton} />
          </div>
          <ThemeChoice />
        </div>
      </SheetContent>
    </Sheet>
  );
}
