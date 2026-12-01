import { getCloudflareContext } from "@opennextjs/cloudflare";
import {
  ArrowUpRight,
  Calendar,
  CalendarPlus,
  CircleCheck,
  CircleHelp,
  DoorOpen,
  Ellipsis,
  ImagePlus,
  Inbox,
  type LucideIcon,
  Pencil,
  Plus,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { HomeHeroStatusCard } from "@/components/admin/home-hero-status";
import { AdminPageHeader } from "@/components/admin/page-header";
import { WeekTraffic } from "@/components/admin/week-traffic";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getDb } from "@/db";
import { requireAdmin } from "@/lib/auth/session";
import { categoryHue } from "@/lib/category-colors";
import { getCurrentSchoolYear } from "@/lib/data/settings";
import { formatDate, formatNumber } from "@/lib/dates/format";
import { nowMs } from "@/lib/dates/ub-time";
import { latestTeamYear, wizardYears, yearTotalsForDashboard } from "@/lib/members/years";
import { getHomeHeroStatus } from "@/lib/news/hero-status";
import { displayYear } from "@/lib/school-year";
import { siteStatus } from "@/lib/stats/status";
import { todayFacts } from "@/lib/stats/today";
import { todoItems } from "@/lib/stats/todos";
import { cn } from "@/lib/utils";

const DAY = 86_400_000;
const CATEGORY_LABEL: Record<string, string> = {
  activity: "Нөлөөлөл",
  education: "Боловсрол",
  charity: "Хандив",
  announcement: "Зарлал",
};

type Row = {
  icon: LucideIcon;
  tone: string;
  title: string;
  detail?: React.ReactNode;
  action?: { label: string; href: string };
};

const ago = (ms: number, now: number) => {
  const days = Math.floor((now - ms) / DAY);
  return days <= 0 ? "өнөөдөр" : `${days} өдрийн өмнө`;
};

/**
 * «Өнөөдөр»: what needs doing now, built from real data (only rows with something to do), this
 * week's visitors, the latest news and the school year. The full statistics moved to
 * /admin/statistics. Server work: two D1 batches + the year totals (Free plan CPU budget).
 */
export default async function AdminDashboard() {
  await requireAdmin();
  const { env } = await getCloudflareContext({ async: true });
  const now = nowMs();
  const db = await getDb();
  const current = await getCurrentSchoolYear();
  const [status, facts, year, latest] = await Promise.all([
    siteStatus(env.DB, now),
    todayFacts(env.DB, now),
    yearTotalsForDashboard(db, current),
    latestTeamYear(db),
  ]);
  const { from, to } = wizardYears(latest, current);
  const yearLabel = displayYear(current);
  const needsNewYear = from !== null && to === current && year.leaders + year.members === 0;

  // Rows of «Хийх зүйлс» (each only when its count is above zero).
  const rows: Row[] = [];
  const apps = facts.applications;
  if (apps.count > 0)
    rows.push({
      icon: Inbox,
      tone: "text-foreground",
      title: `${apps.count} шинэ өргөдөл хүлээгдэж байна`,
      detail: (
        <>
          {apps.oldestAt !== null && <>Хамгийн хуучин нь {ago(apps.oldestAt, now)} ирсэн · </>}
          {apps.latest.map((a, i) => (
            <span key={a.id}>
              {i > 0 && ", "}
              <Link
                href={`/admin/applications?q=${encodeURIComponent(a.name)}`}
                className="hover:text-foreground hover:underline"
              >
                {a.name}
              </Link>
            </span>
          ))}
        </>
      ),
      action: { label: "Шалгах", href: "/admin/applications?status=new" },
    });
  if (facts.drafts.count > 0)
    rows.push({
      icon: Pencil,
      tone: "text-link",
      title: `${facts.drafts.count} мэдээ ноорог хэвээр байна`,
      detail: facts.drafts.titles.map((t) => `«${t}»`).join(", "),
      action: { label: "Үргэлжлүүлэх", href: "/admin/news?status=draft" },
    });
  const faqDrafts = facts.faq.total - facts.faq.published;
  if (faqDrafts > 0)
    rows.push({
      icon: CircleHelp,
      tone: "text-muted-foreground",
      title: `${faqDrafts} түгээмэл асуулт нийтлэгдээгүй`,
      detail: "Ноорог байдлаар хадгалагдсан",
      action: { label: "Нийтлэх", href: "/admin/faq" },
    });
  if (facts.upcoming.first) {
    const first = facts.upcoming.first;
    const days = Math.max(0, Math.ceil((first.startsAt - now) / DAY));
    rows.push({
      icon: Calendar,
      tone: "text-link",
      title:
        facts.upcoming.count > 1
          ? `Ирэх 7 хоногт ${facts.upcoming.count} арга хэмжээ`
          : days === 0
            ? "Арга хэмжээ өнөөдөр"
            : `Арга хэмжээ ${days} хоногийн дараа`,
      detail: `${first.title} · ${formatDate("mn", first.startsAt, "long")}`,
      action: { label: "Харах", href: `/admin/events/${first.id}` },
    });
  }
  // Other existing reminders (closing recruitment, accounts without a name, no FAQ at all).
  for (const t of todoItems(
    {
      newApplications: 0,
      recruitmentClosesAt: null,
      faqTotal: facts.faq.total,
      faqPublished: facts.faq.total === 0 ? 0 : 1,
      usersWithoutName: 0,
    },
    now,
  ))
    rows.push({
      icon: CircleHelp,
      tone: "text-muted-foreground",
      title: t.text,
      action: t.href ? { label: t.action ?? "Харах", href: t.href } : undefined,
    });
  const extra = await extraTodos(env.DB, now);
  rows.push(...extra);
  for (const s of status) rows.push({ icon: TriangleAlert, tone: "text-warning", title: s });

  const n = rows.length;
  const heroStatus = await getHomeHeroStatus();

  return (
    <>
      <AdminPageHeader
        eyebrow={`${yearLabel} хичээлийн жил`}
        title={
          n > 0
            ? `Сайн байна уу. Өнөөдөр хийх ${n} зүйл байна.`
            : "Сайн байна уу. Өнөөдөр хийх зүйл алга."
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/admin/gallery/new">
                <ImagePlus className="size-[18px]" aria-hidden="true" />
                Зураг нэмэх
              </Link>
            </Button>
            <Button asChild>
              <Link href="/admin/news/new">
                <Plus className="size-[18px]" aria-hidden="true" />
                Мэдээ бичих
              </Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Бусад үйлдэл">
                  <Ellipsis className="size-[18px]" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem asChild>
                  <Link href="/admin/events/new">
                    <CalendarPlus aria-hidden="true" /> Арга хэмжээ нэмэх
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/admin/recruitment/new">
                    <DoorOpen aria-hidden="true" /> Элсэлт нээх
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />
      {status.length === 0 && (
        <p
          role="status"
          className="-mt-3 mb-5 flex items-center gap-2 text-sm text-muted-foreground"
        >
          <CircleCheck className="size-4 text-success" aria-hidden="true" />
          Сайт хэвийн ажиллаж байна
        </p>
      )}

      <HomeHeroStatusCard status={heroStatus} />

      {/* KPI cards: each opens the matching task. */}
      <ul className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {[
          {
            label: "Шинэ өргөдөл",
            value: apps.count,
            href: "/admin/applications?status=new",
            fill: "bg-yellow",
          },
          {
            label: "Ноорог мэдээ",
            value: facts.drafts.count,
            href: "/admin/news?status=draft",
            fill: "bg-sky",
          },
          {
            label: "Ирэх 7 хоногийн арга хэмжээ",
            value: facts.upcoming.count,
            href: "/admin/events",
            fill: "bg-lavender",
          },
          {
            label: `${yearLabel} оны гишүүд`,
            value: year.leaders + year.members,
            href: "/admin/members",
            fill: "bg-sky",
          },
        ].map((k) => (
          <li key={k.label}>
            <Link
              href={k.href}
              className={cn(
                "group flex h-full flex-col justify-between gap-6 rounded-lg p-5 text-on-accent",
                k.fill,
              )}
            >
              <span className="flex items-start justify-between gap-2 text-sm leading-5 font-semibold">
                {k.label}
                <ArrowUpRight className="size-[18px] shrink-0" aria-hidden="true" />
              </span>
              <span className="text-[40px] leading-[44px] font-bold tracking-[-0.04em] tabular-nums group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4">
                {formatNumber(k.value)}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="grid gap-4 lg:grid-cols-12">
        <section
          aria-labelledby="todo-title"
          className="overflow-hidden rounded-lg border border-border bg-card lg:col-span-7"
        >
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 id="todo-title" className="text-base font-semibold">
              Хийх зүйлс
            </h2>
            <span className="text-[13px] text-muted-foreground tabular-nums">{n}</span>
          </div>
          {n === 0 ? (
            <p className="px-5 py-4 text-sm text-muted-foreground">Одоогоор хийх зүйл алга.</p>
          ) : (
            <ul className="divide-y divide-border">
              {rows.map((r) => (
                <li
                  key={r.title}
                  className="grid grid-cols-[28px_1fr] items-center gap-x-3.5 gap-y-1 px-5 py-3.5 sm:grid-cols-[28px_1fr_auto]"
                >
                  <r.icon
                    className={cn("size-[18px]", r.tone)}

                    aria-hidden="true"
                  />
                  <span className="text-sm leading-5">
                    <b className="font-semibold">{r.title}</b>
                    {r.detail && (
                      <span className="block text-[13px] text-muted-foreground">{r.detail}</span>
                    )}
                  </span>
                  {r.action && (
                    <Link
                      href={r.action.href}
                      className="col-start-2 inline-flex min-h-10 items-center text-sm font-semibold text-link hover:underline sm:col-start-3 pointer-coarse:min-h-11"
                    >
                      {r.action.label} →
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <Card className="lg:col-span-5">
          <WeekTraffic />
          {/* Membership status: open = an active recruitment period (managed in «Элсэлт»). */}
          <Link
            href="/admin/recruitment"
            className="mt-auto flex items-center justify-between gap-3 rounded-xl bg-surface-1 px-4 py-3 hover:bg-surface-2"
          >
            <span className="font-semibold">Гишүүнчлэл</span>
            <span
              className={cn(
                "inline-flex items-center gap-2 rounded-full px-3 py-1 text-[13px] font-semibold",
                facts.recruitmentOpen
                  ? "bg-success-soft text-success"
                  : "bg-card text-muted-foreground",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "size-2 rounded-full",
                  facts.recruitmentOpen ? "bg-success" : "bg-dim",
                )}
              />
              {facts.recruitmentOpen ? "Нээлттэй" : "Хаалттай"}
            </span>
          </Link>
        </Card>

        <section
          aria-labelledby="latest-news"
          className="overflow-hidden rounded-lg border border-border bg-card lg:col-span-8"
        >
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 id="latest-news" className="text-base font-semibold">
              Сүүлийн мэдээ
            </h2>
            <Link
              href="/admin/news"
              className="tap-target text-sm font-semibold text-link hover:underline"
            >
              Бүгд →
            </Link>
          </div>
          {facts.latestNews.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted-foreground">Мэдээ одоогоор алга.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Гарчиг</TableHead>
                  <TableHead>Ангилал</TableHead>
                  <TableHead>Төлөв</TableHead>
                  <TableHead>Огноо</TableHead>
                  <TableHead className="pr-5 text-right">
                    <span className="sr-only">Засах</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {facts.latestNews.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="max-w-[20rem] pl-5 font-semibold whitespace-normal">
                      <Link
                        href={`/admin/news/${r.id}`}
                        className="flex items-center gap-3 hover:underline"
                      >
                        <span className="block size-11 shrink-0 overflow-hidden rounded-md bg-surface-2">
                          {r.coverUrl && (
                            // eslint-disable-next-line @next/next/no-img-element -- R2 thumbnail
                            <img
                              src={r.coverUrl}
                              alt=""
                              width={44}
                              height={44}
                              loading="lazy"
                              className="size-full object-cover"
                            />
                          )}
                        </span>
                        <span className="line-clamp-2">{r.title}</span>
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge variant={categoryHue(r.category)}>
                        {CATEGORY_LABEL[r.category] ?? r.category}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={r.status === "published" ? "success" : "warning"}>
                        {r.status === "published" ? "Нийтлэгдсэн" : "Ноорог"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground tabular-nums">
                      {r.publishedAt && r.status === "published"
                        ? formatDate("mn", r.publishedAt, "numeric")
                        : "—"}
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      <Button asChild variant="ghost" size="icon" aria-label={`Засах: ${r.title}`}>
                        <Link href={`/admin/news/${r.id}`}>
                          <Pencil className="size-4" aria-hidden="true" />
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>

        <section
          aria-labelledby="year-title"
          className="flex flex-col gap-3 rounded-lg border border-border bg-card px-5 py-[18px] lg:col-span-4"
        >
          <h2 id="year-title" className="text-base font-semibold">
            Хичээлийн жил
          </h2>
          <p className="text-sm leading-[22px] text-muted-foreground">
            {year.leaders + year.members === 0
              ? `${yearLabel} оны гишүүд одоогоор бүртгэгдээгүй байна.`
              : `${yearLabel} онд ${year.leaders} удирдлага, ${year.members} гишүүн бүртгэгдсэн.`}
            {needsNewYear &&
              ` Шинэ жил эхлүүлэхэд ${displayYear(from)} оны гишүүд архивт хадгалагдана.`}
          </p>
          <ul className="grid grid-cols-3 gap-2 text-sm lg:grid-cols-1 xl:grid-cols-3">
            {[
              { label: "Удирдлага", value: year.leaders, href: "/admin/members", icon: UserRound },
              { label: "Гишүүн", value: year.members, href: "/admin/members", icon: UserRound },
              { label: "Сайн дурын цаг", value: year.hours, href: "/admin/hours", icon: UserRound },
            ].map((tile) => (
              <li key={tile.label}>
                <Link
                  href={tile.href}
                  className="block rounded-xl bg-surface-1 px-3 py-2 hover:bg-surface-2"
                >
                  <span className="block text-xl font-bold tabular-nums">
                    {formatNumber(tile.value)}
                  </span>
                  <span className="text-[13px] text-muted-foreground">{tile.label}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between border-t border-border pt-3 text-sm">
            <span>Элсэлт</span>
            <Badge variant={facts.recruitmentOpen ? "success" : "secondary"}>
              {facts.recruitmentOpen ? "Нээлттэй" : "Хаалттай"}
            </Badge>
          </div>
          <Button asChild variant="outline" className="mt-auto">
            <Link href="/admin/school-year">Шинэ жил эхлүүлэх</Link>
          </Button>
        </section>
      </div>
    </>
  );
}

/** Reminders that already existed on the dashboard: recruitment closing soon, nameless users. */
async function extraTodos(db: D1Database, now: number): Promise<Row[]> {
  const [period, noName] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT closes_at c FROM recruitment_periods WHERE opens_at <= ? AND closes_at > ? ORDER BY closes_at LIMIT 1`,
      )
      .bind(now, now),
    db.prepare(`SELECT count(*) n FROM users WHERE trim(name) = '' AND banned = 0`),
  ]);
  const closes = period?.results[0]?.c;
  return todoItems(
    {
      newApplications: 0,
      recruitmentClosesAt: closes == null ? null : Number(closes),
      faqTotal: 1,
      faqPublished: 1,
      usersWithoutName: Number(noName?.results[0]?.n ?? 0),
    },
    now,
  ).map((t) => ({
    icon: t.href?.includes("users") ? UserRound : DoorOpen,
    tone: "text-link",
    title: t.text,
    action: t.href ? { label: t.action ?? "Харах", href: t.href } : undefined,
  }));
}
