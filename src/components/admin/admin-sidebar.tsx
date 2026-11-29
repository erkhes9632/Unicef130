"use client";

import { ExternalLink, Menu, Moon, PanelLeftClose, PanelLeftOpen, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useState, useSyncExternalStore } from "react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from "@/components/ui/sidebar";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { adminNavGroups, isActiveHref } from "./admin-nav";

export type AdminCounts = { applications: number; drafts: number };

const SITE_LOCALE_KEY = "admin-site-locale";
const noop = () => () => {};

/** The language of the public site the admin opens from here («Сайт руу буцах»). */
function useSiteLocale(): ["mn" | "en", (l: "mn" | "en") => void] {
  const stored = useSyncExternalStore(
    noop,
    () => localStorage.getItem(SITE_LOCALE_KEY),
    () => null,
  );
  const [locale, setLocale] = useState<"mn" | "en" | null>(null);
  const value = locale ?? (stored === "en" ? "en" : "mn");
  return [
    value,
    (l) => {
      localStorage.setItem(SITE_LOCALE_KEY, l);
      setLocale(l);
    },
  ];
}

/** Tablets (768–1279 px) start collapsed when the admin has not chosen yet (no cookie). */
function TabletDefault({ chosen }: { chosen: boolean }) {
  const { setOpen, isMobile } = useSidebar();
  useEffect(() => {
    if (!chosen && !isMobile && window.innerWidth < 1280) setOpen(false);
    // Once, on the first visit only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

function ThemeButton() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button
      type="button"
      aria-label="Өнгөний горим солих"
      title="Өнгөний горим солих"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-1 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <Sun className="size-4 dark:hidden" aria-hidden="true" />
      <Moon className="hidden size-4 dark:block" aria-hidden="true" />
    </button>
  );
}

function AdminSidebar({
  counts,
  role,
  email,
  search,
  account,
}: {
  counts: AdminCounts;
  role: string;
  email: string;
  search: React.ReactNode;
  account: React.ReactNode;
}) {
  const pathname = usePathname();
  const { state, peek, toggleSidebar, isMobile, setOpenMobile } = useSidebar();
  const collapsed = state === "collapsed" && !peek && !isMobile;
  const [siteLocale, setSiteLocale] = useSiteLocale();
  const siteHref = siteLocale === "en" ? "/en" : "/";
  const close = () => isMobile && setOpenMobile(false);
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <Sidebar collapsible="icon" role="complementary" aria-label="Админы хажуугийн цэс">
      <SidebarHeader className={cn("gap-3 px-3.5 pt-5", collapsed && "items-center px-2")}>
        <div
          className={cn(
            "flex items-center justify-between gap-2 pl-2",
            collapsed && "flex-col pl-0",
          )}
        >
          <Link
            href="/admin"
            title="Удирдлагын нүүр"
            aria-label="Удирдлагын нүүр"
            className="flex min-h-10 items-center rounded-lg"
          >
            {collapsed ? (
              <BrandLogo variant="mark" locale="mn" alt="" height={36} />
            ) : (
              <span className="flex items-center gap-2.5">
                <BrandLogo variant="mark" locale="mn" alt="" height={36} />
                <span className="text-sm leading-4 font-bold">
                  130-р сургуулийн
                  <br />
                  <span className="text-link">UNICEF клуб</span>
                </span>
              </span>
            )}
          </Link>
          {!isMobile && (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={collapsed ? "Цэс дэлгэх" : "Цэс хураах"}
              title={`${collapsed ? "Цэс дэлгэх" : "Цэс хураах"} (Ctrl/⌘ + B)`}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-1 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Toggle className="size-[18px]" aria-hidden="true" />
            </button>
          )}
        </div>
        {search}
      </SidebarHeader>

      <SidebarContent className="px-3.5 group-data-[collapsible=icon]:px-2">
        <nav aria-label="Админ цэс">
          {adminNavGroups.map((group) => (
            <SidebarGroup key={group.title} className="px-0">
              <SidebarGroupLabel className="h-auto gap-2 px-3 pb-2 text-[13px] font-medium text-muted-foreground group-data-[collapsible=icon]:hidden">
                {group.title}
              </SidebarGroupLabel>
              <SidebarMenu className="gap-0.5">
                {group.items.map(({ href, label, icon: Icon, badge }) => {
                  const active = isActiveHref(pathname, href);
                  const n = badge ? counts[badge] : 0;
                  return (
                    <SidebarMenuItem key={href}>
                      <SidebarMenuButton asChild isActive={active} tooltip={label}>
                        <Link
                          href={href}
                          onClick={close}
                          aria-current={active ? "page" : undefined}
                          aria-label={collapsed ? (n > 0 ? `${label} (${n})` : label) : undefined}
                          className="relative"
                        >
                          <Icon aria-hidden="true" />
                          <span className="flex-1 truncate group-data-[collapsible=icon]:hidden">
                            {label}
                          </span>
                          {/* Collapsed: a 9 px dot (club orange) on the icon's corner instead of a number. */}
                          {n > 0 && (
                            <span
                              aria-hidden="true"
                              className="absolute top-2 right-2 hidden size-[9px] rounded-full bg-mark-3 ring-2 ring-sidebar group-data-[collapsible=icon]:block"
                            />
                          )}
                        </Link>
                      </SidebarMenuButton>
                      {n > 0 && (
                        <SidebarMenuBadge
                          className={cn(
                            "top-3 right-2 h-5 rounded-full px-2 text-xs font-semibold tabular-nums",
                            badge === "applications"
                              ? "bg-yellow text-on-accent peer-data-active/menu-button:bg-yellow"
                              : "bg-surface-2 text-foreground",
                          )}
                        >
                          {n}
                          <span className="sr-only">
                            {badge === "applications" ? " шинэ өргөдөл" : " ноорог"}
                          </span>
                        </SidebarMenuBadge>
                      )}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>

      <SidebarFooter className="gap-3 px-3.5 pb-4 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-2">
        <div
          className={cn(
            "flex items-center justify-between gap-1.5 px-2",
            collapsed && "flex-col gap-2 px-0",
          )}
        >
          {collapsed ? (
            <button
              type="button"
              onClick={() => setSiteLocale(siteLocale === "mn" ? "en" : "mn")}
              aria-label={`Сайтын хэл: ${siteLocale === "mn" ? "Монгол" : "English"}. Солих`}
              title="Сайтын хэл"
              className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-surface-1 px-2 text-xs font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              {siteLocale === "mn" ? "МН" : "EN"}
            </button>
          ) : (
            <ToggleGroup
              type="single"
              variant="compact"
              value={siteLocale}
              onValueChange={(v) => v && setSiteLocale(v as "mn" | "en")}
              aria-label="Сайтын хэл («Сайт руу буцах»)"
            >
              <ToggleGroupItem value="mn" lang="mn" aria-label="Монгол">
                МН
              </ToggleGroupItem>
              <ToggleGroupItem value="en" lang="en" aria-label="English">
                EN
              </ToggleGroupItem>
            </ToggleGroup>
          )}
          <ThemeButton />
        </div>
        <div
          className={cn(
            "flex items-center gap-2.5 border-t border-border px-2 pt-3.5 text-[13px] leading-5",
            collapsed && "flex-col px-0",
          )}
        >
          {account}
          {!collapsed && (
            <span className="min-w-0">
              <span className="block truncate font-medium">{role}</span>
              <span className="block truncate text-xs text-muted-foreground">{email}</span>
              <a
                href={siteHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-1 text-muted-foreground hover:text-foreground hover:underline"
              >
                Сайт руу буцах
                <ExternalLink className="size-[13px]" aria-hidden="true" />
                <span className="sr-only"> (шинэ цонхонд)</span>
              </a>
            </span>
          )}
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

/** Phones: a top bar with the menu button (the sidebar opens as a Sheet). */
function MobileBar({ account }: { account: React.ReactNode }) {
  const { toggleSidebar } = useSidebar();
  const pathname = usePathname();
  // The current section's name (the longest matching menu item).
  const title =
    adminNavGroups
      .flatMap((g) => g.items)
      .filter((i) => isActiveHref(pathname, i.href))
      .sort((a, b) => b.href.length - a.href.length)[0]?.label ?? "";
  return (
    <div className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border bg-background/88 px-3 backdrop-blur-[14px] md:hidden">
      <Button variant="ghost" size="icon" aria-label="Цэс нээх" onClick={toggleSidebar}>
        <Menu className="size-5" aria-hidden="true" />
      </Button>
      <Link href="/admin" aria-label="Удирдлагын нүүр" className="flex min-h-10 items-center">
        <BrandLogo variant="mark" locale="mn" alt="" height={32} />
      </Link>
      <span className="min-w-0 truncate text-[15px] font-bold">{title}</span>
      <div className="ml-auto flex items-center">{account}</div>
    </div>
  );
}

/**
 * Admin shell: shadcn Sidebar (collapsible to a 76 px icon rail, hover peek over the content,
 * remembered in the `sidebar_state` cookie, Ctrl/⌘ + B), a Sheet on phones, the page on the right.
 */
export function AdminShell({
  defaultOpen,
  counts,
  role,
  email,
  search,
  account,
  mobileAccount,
  children,
}: {
  /** From the cookie; undefined = not chosen yet (tablets then start collapsed). */
  defaultOpen: boolean | undefined;
  counts: AdminCounts;
  role: string;
  email: string;
  search: React.ReactNode;
  account: React.ReactNode;
  mobileAccount: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <TooltipProvider delayDuration={200}>
      <SidebarProvider
        defaultOpen={defaultOpen ?? true}
        data-admin=""
        className="min-h-dvh bg-surface-1"
      >
        <TabletDefault chosen={defaultOpen !== undefined} />
        <AdminSidebar counts={counts} role={role} email={email} search={search} account={account} />
        <div className="flex min-w-0 flex-1 flex-col">
          <MobileBar account={mobileAccount} />
          {children}
        </div>
      </SidebarProvider>
    </TooltipProvider>
  );
}
