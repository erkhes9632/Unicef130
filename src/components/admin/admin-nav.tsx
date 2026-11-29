import {
  BarChart3,
  Calendar,
  ChartLine,
  CircleHelp,
  Clock,
  DoorOpen,
  FileText,
  HandHeart,
  Images,
  Inbox,
  LayoutDashboard,
  type LucideIcon,
  Newspaper,
  Settings2,
  UserCog,
  Users,
} from "lucide-react";

export type AdminNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Count shown next to the item (a dot when the sidebar is collapsed). */
  badge?: "applications" | "drafts";
};

/**
 * The admin menu: the daily work first («Удирдлага»), then every other admin page, so no route
 * is lost. Each item has a Lucide icon (18 px, stroke 1.75).
 */
export const adminNavGroups: { title: string; items: AdminNavItem[] }[] = [
  {
    title: "Удирдлага",
    items: [
      { href: "/admin", label: "Өнөөдөр", icon: LayoutDashboard },
      { href: "/admin/news", label: "Мэдээ", icon: Newspaper, badge: "drafts" },
      { href: "/admin/events", label: "Арга хэмжээ", icon: Calendar },
      { href: "/admin/gallery", label: "Зургийн цомог", icon: Images },
      { href: "/admin/members", label: "Гишүүд", icon: Users },
      { href: "/admin/applications", label: "Өргөдөл", icon: Inbox, badge: "applications" },
      { href: "/admin/faq", label: "Түгээмэл асуулт", icon: CircleHelp },
      { href: "/admin/statistics", label: "Статистик", icon: ChartLine },
      { href: "/admin/settings", label: "Тохиргоо", icon: Settings2 },
    ],
  },
  {
    title: "Бусад хуудас",
    items: [
      { href: "/admin/recruitment", label: "Элсэлт", icon: DoorOpen },
      { href: "/admin/hours", label: "Сайн дурын цаг", icon: Clock },
      { href: "/admin/impact", label: "Жилийн үр дүн", icon: BarChart3 },
      { href: "/admin/pages/about", label: "Бидний тухай", icon: FileText },
      { href: "/admin/pages/support", label: "Дэмжих хуудас", icon: HandHeart },
      { href: "/admin/users", label: "Хэрэглэгчид", icon: UserCog },
    ],
  },
];

/** Every admin page (the ⌘K palette lists them). */
export const adminNav: AdminNavItem[] = adminNavGroups.flatMap((g) => g.items);

export const isActiveHref = (pathname: string, href: string) =>
  href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
