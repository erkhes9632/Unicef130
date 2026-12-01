"use client";

import { ExternalLink, Menu, Moon, PanelLeftClose, PanelLeftOpen, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect } from "react";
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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { adminNavGroups, isActiveHref } from "./admin-nav";
import { AdminUserMenu } from "./admin-user-menu";

export type AdminCounts = { applications: number; drafts: number };

/** Tablets (768–1279 px) start collapsed when the admin has not chosen yet (no cookie). */
function TabletDefault({ chosen }: { chosen: boolean }) {
  const { setOpen, isMobile } = useSidebar();
  useEffect(() => {
    if (!chosen && !isMobile && window.innerWidth < 1280) {
      // One jump instead of a 200 ms width animation (each frame counted as a layout shift).
      const root = document.documentElement;
      root.classList.add("sidebar-instant");
      setOpen(false);
      requestAnimationFrame(() =>
        requestAnimationFrame(() => root.classList.remove("sidebar-instant")),
      );
    }
    // Once, on the first visit only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

const iconButton =
  "inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-1 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-coarse:size-11";

/** A 32 px round icon control with a tooltip (on the side that has room). */
function IconTip({
  label,
  side,
  children,
}: {
  label: string;
  side: "top" | "right";
  children: React.ReactElement;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  );
}

function ThemeButton({ side }: { side: "top" | "right" }) {
  const { resolvedTheme, setTheme } = useTheme();
  const label = resolvedTheme === "dark" ? "Гэрэл горим руу шилжих" : "Харанхуй горим руу шилжих";
  return (
    <IconTip label={label} side={side}>
      <button
        type="button"
        aria-label={label}
        data-admin-theme=""
        onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        className={iconButton}
      >
        <Sun className="size-4 dark:hidden" aria-hidden="true" />
        <Moon className="hidden size-4 dark:block" aria-hidden="true" />
      </button>
    </IconTip>
  );
}

function SiteButton({ side }: { side: "top" | "right" }) {
  return (
    <IconTip label="Сайтыг шинэ цонхонд нээх" side={side}>
      <a
        href="/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Сайтыг шинэ цонхонд нээх"
        data-admin-site=""
        className={iconButton}
      >
        <ExternalLink className="size-4" aria-hidden="true" />
      </a>
    </IconTip>
  );
}

function AdminSidebar({
  counts,
  name,
  email,
  search,
}: {
  counts: AdminCounts;
  name: string;
  email: string;
  search: React.ReactNode;
}) {
  const pathname = usePathname();
  const { state, peek, toggleSidebar, isMobile, setOpenMobile } = useSidebar();
  const collapsed = state === "collapsed" && !peek && !isMobile;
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
            className="flex min-h-10 min-w-10 items-center rounded-lg pointer-coarse:min-h-11 pointer-coarse:min-w-11"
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
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-1 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-coarse:size-11"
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

      {/*
        Footer: a row of icon controls (theme, public site), then the account card. Collapsed: the
        same controls stacked, then the avatar; every control has a tooltip.
      */}
      <SidebarFooter
        data-admin-footer=""
        className={cn("gap-2 px-3.5 pb-4", collapsed && "items-center px-2")}
      >
        <div
          className={cn("flex items-center gap-2 px-2", collapsed && "flex-col px-0")}
          role="group"
          aria-label="Тохиргоо"
        >
          <ThemeButton side={collapsed ? "right" : "top"} />
          <SiteButton side={collapsed ? "right" : "top"} />
        </div>
        <div className={cn("border-t border-border pt-2", collapsed && "flex justify-center")}>
          <AdminUserMenu
            name={name}
            email={email}
            compact={collapsed}
            side={collapsed ? "right" : "top"}
          />
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

/** Phones: a top bar with the menu button (the sidebar opens as a Sheet). */
function MobileBar({ name, email }: { name: string; email: string }) {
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
      <Link
        href="/admin"
        aria-label="Удирдлагын нүүр"
        className="flex min-h-11 min-w-11 items-center justify-center"
      >
        <BrandLogo variant="mark" locale="mn" alt="" height={32} />
      </Link>
      <span className="min-w-0 truncate text-[15px] font-bold">{title}</span>
      <div className="ml-auto flex items-center">
        <AdminUserMenu name={name} email={email} compact side="bottom" />
      </div>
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
  name,
  email,
  search,
  children,
}: {
  /** From the cookie; undefined = not chosen yet (tablets then start collapsed). */
  defaultOpen: boolean | undefined;
  counts: AdminCounts;
  /** The admin's own name and e-mail (D1). */
  name: string;
  email: string;
  search: React.ReactNode;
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
        <AdminSidebar counts={counts} name={name} email={email} search={search} />
        <div className="flex min-w-0 flex-1 flex-col">
          <MobileBar name={name} email={email} />
          {children}
        </div>
      </SidebarProvider>
    </TooltipProvider>
  );
}
