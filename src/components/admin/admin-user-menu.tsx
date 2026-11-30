"use client";

import { useClerk, useUser } from "@clerk/nextjs";
import { ChevronsUpDown, ExternalLink, Globe, LogOut, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/** First letter of the name (or of the e-mail), for the avatar without a photo. */
export function initialOf(name: string, email: string) {
  return (name.trim() || email.trim() || "?").charAt(0).toLocaleUpperCase("mn");
}

/** 32 px avatar: the Clerk photo when the account has one, else the initial. */
function Avatar({ name, email }: { name: string; email: string }) {
  const { user } = useUser();
  const photo = user?.hasImage ? user.imageUrl : null;
  return (
    <span
      aria-hidden="true"
      className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-sky text-sm font-bold text-on-accent"
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- Clerk-hosted avatar, 32 px
        <img src={photo} alt="" width={32} height={32} className="size-full object-cover" />
      ) : (
        initialOf(name, email)
      )}
    </span>
  );
}

/**
 * The account card at the bottom of the admin sidebar: avatar, name with an «Админ» pill and the
 * e-mail (one line, cut with «…», full text on hover). The whole card opens a menu: Clerk account,
 * the public site in Mongolian / English (new tab), sign out. `compact`: the avatar alone
 * (collapsed rail, phone top bar).
 */
export function AdminUserMenu({
  name,
  email,
  compact = false,
  side = "top",
}: {
  name: string;
  email: string;
  compact?: boolean;
  side?: "top" | "right" | "bottom";
}) {
  const { openUserProfile, signOut } = useClerk();
  const label = `${name || email} · Админ`;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Бүртгэлийн цэс: ${label}`}
        title={compact ? label : undefined}
        data-admin-user-menu=""
        className={cn(
          "flex items-center rounded-lg text-left outline-none hover:bg-surface-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[state=open]:bg-surface-1",
          compact
            ? "size-10 shrink-0 justify-center rounded-full pointer-coarse:size-11"
            : "w-full gap-2.5 px-2 py-2 pointer-coarse:min-h-11",
        )}
      >
        <Avatar name={name} email={email} />
        {!compact && (
          <>
            <span className="flex min-w-0 flex-1 flex-col justify-center">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[13px] leading-5 font-semibold">
                  {name || email}
                </span>
                <Badge
                  variant="sky"
                  className="min-h-0 px-1.5 py-0 text-[11px] leading-4 font-semibold"
                >
                  Админ
                </Badge>
              </span>
              {name && (
                <span title={email} className="truncate text-xs leading-4 text-muted-foreground">
                  {email}
                </span>
              )}
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={side}
        align={compact ? "end" : "start"}
        sideOffset={8}
        className="w-60 [&_[role=menuitem]]:min-h-9 [&_[role=menuitem]]:pointer-coarse:min-h-11"
      >
        <DropdownMenuItem onSelect={() => openUserProfile()}>
          <UserRound aria-hidden="true" />
          Бүртгэл
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href="/" target="_blank" rel="noopener noreferrer">
            <Globe aria-hidden="true" />
            <span className="flex-1">Сайт (Монгол)</span>
            <ExternalLink className="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span className="sr-only"> (шинэ цонхонд)</span>
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href="/en" target="_blank" rel="noopener noreferrer">
            <Globe aria-hidden="true" />
            <span className="flex-1">Сайт (English)</span>
            <ExternalLink className="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span className="sr-only"> (шинэ цонхонд)</span>
          </a>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => void signOut({ redirectUrl: "/" })}>
          <LogOut aria-hidden="true" />
          Гарах
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
