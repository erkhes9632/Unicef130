"use client";

import { LogIn, UserRound } from "lucide-react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { AccountLink } from "./account-dropdown";
import { useHeaderSession } from "./use-header-session";

/** The menu library is fetched only for signed-in visitors (most visitors never need it). */
const AccountDropdown = dynamic(() => import("./account-dropdown").then((m) => m.AccountDropdown), {
  ssr: false,
  loading: () => (
    <span
      aria-hidden="true"
      className="ml-1 inline-flex size-[42px] items-center justify-center rounded-full bg-surface-1 text-link"
    >
      <UserRound className="size-5" />
    </span>
  ),
});

type Labels = {
  signIn: string;
  admin: string;
  me: string;
  application: string;
  account: string;
  signOut: string;
};

/** Signed out: "Нэвтрэх". Signed in: a menu with links for the role and "Гарах". */
export function HeaderAccountClient({ labels }: { labels: Labels }) {
  const { signedIn, role } = useHeaderSession();
  if (!signedIn) {
    return (
      <Button asChild variant="ink" className="ml-1.5 max-sm:size-10 max-sm:px-0">
        <Link href="/sign-in">
          <LogIn className="sm:hidden" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">{labels.signIn}</span>
        </Link>
      </Button>
    );
  }
  const links: AccountLink[] = [
    ...(role === "admin" ? [{ href: "/admin", label: labels.admin, icon: "admin" as const }] : []),
    role === "admin" || role === "member"
      ? { href: "/me", label: labels.me, icon: "me" as const, localized: true }
      : { href: "/join", label: labels.application, icon: "application" as const, localized: true },
  ];
  return (
    <AccountDropdown
      links={links}
      label={labels.account}
      signOut={{ href: "/sign-out", label: labels.signOut }}
    />
  );
}
