"use client";

import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RoleHint } from "@/lib/auth/role-hint";
import { cn } from "@/lib/utils";
import { useHeaderSession } from "./use-header-session";

export type CtaLabels = { join: string; me: string; admin: string };
export type CtaKind = "join" | "me" | "admin";

export function ctaKind(signedIn: boolean, role: RoleHint | null): CtaKind {
  if (!signedIn) return "join";
  return role === "admin" ? "admin" : role === "member" ? "me" : "join";
}

/**
 * Header shortcut by role (display only — every page checks access itself): admins get the
 * outline «Админ» pill (icon only on narrow laptops). Members reach /me through the avatar
 * menu; «Гишүүн болох» lives in the hero, the «Оролцох» menu and the phone menu.
 */
export function HeaderCta({
  labels,
  className,
}: {
  labels: CtaLabels;
  /** Kept for callers: the join button is no longer in the desktop header. */
  joinOpen?: boolean;
  className?: string;
}) {
  const { signedIn, role } = useHeaderSession();
  if (ctaKind(signedIn, role) !== "admin") return null;
  return (
    <Button asChild variant="ghost" className={cn("border border-border", className)}>
      {/* A full page load: /admin needs the account-area CSP (see lib/auth/account-paths.ts). */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- intentional full page load */}
      <a href="/admin">
        <ShieldCheck aria-hidden="true" />
        <span className="max-[1100px]:sr-only">{labels.admin}</span>
      </a>
    </Button>
  );
}
