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
      // Icon only up to 1100 px (like the «Админ» pill): at 1024 the Mongolian menu and the
      // full «Нэвтрэх» pill did not fit (35 px of horizontal scroll).
      <Button asChild variant="ink" className="ml-1.5 max-[1100px]:size-10 max-[1100px]:px-0">
        <Link href="/sign-in">
          <LogIn className="min-[1101px]:hidden" aria-hidden="true" />
          <span className="max-[1100px]:sr-only">{labels.signIn}</span>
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
