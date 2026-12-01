import {
  Ban,
  CalendarClock,
  Check,
  CheckCircle2,
  Lock,
  LogIn,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MemberAreaLink } from "@/components/auth/member-area-link";
import { BrandLockup } from "@/components/brand/brand-lockup";
import { Countdown } from "@/components/common/countdown";
import { PageHero } from "@/components/common/page-hero";
import { JoinScreen } from "@/components/join/join-screen";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { SIGN_IN_PATH } from "@/lib/auth/roles";
import { pick } from "@/lib/data/localize";
import { getSiteSettings } from "@/lib/data/settings";
import { formatDate } from "@/lib/dates/format";
import { getRecruitmentState } from "@/lib/recruitment/data";
import { loadJoinPersonal } from "@/lib/recruitment/join-personal";
import {
  decideJoinScreen,
  possibleJoinScreens,
  type JoinFacts,
  type JoinHeroKey,
  type JoinMainKey,
} from "@/lib/recruitment/join-screen";
import { normalizeClass } from "@/lib/recruitment/logic";
import { pageMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";

/** Shared by /join (signed in, per user) and /join/guest (signed out, cached). */
export async function joinMetadata(locale: Locale): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "Join" });
  return pageMetadata({
    locale,
    path: "/join",
    title: t("metaTitle"),
    description: t("description"),
  });
}

const noticeTones = {
  primary: "bg-sky text-on-accent",
  success: "bg-success-soft text-success",
  danger: "bg-destructive-soft text-destructive",
  muted: "bg-muted text-muted-foreground",
} as const;

/** One state of /join: icon, one sentence, one primary action. */
function Notice({
  icon: Icon,
  title,
  body,
  tone = "primary",
  logo,
  children,
}: {
  icon: typeof Check;
  /** Shown instead of the icon tile (the club logo on the visitor's card). */
  logo?: React.ReactNode;
  title: string;
  body: string;
  tone?: keyof typeof noticeTones;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-5 rounded-3xl bg-card p-6 text-center ring-1 ring-border sm:p-10">
      {logo ?? (
        <span
          className={cn("flex size-16 items-center justify-center rounded-3xl", noticeTones[tone])}
        >
          <Icon className="size-8" aria-hidden="true" />
        </span>
      )}
      <div className="max-w-md">
        <h2 className="text-2xl font-bold">{title}</h2>
        <p className="mt-1 text-muted-foreground">{body}</p>
      </div>
      {children}
    </div>
  );
}

/**
 * - `signedIn={false}`: the visitor view, decided here without reading the session (cached; the
 *   proxy sends signed-out visitors of /join to /join/guest).
 * - `deferred`: the cached page for signed-in visitors (/join/member): every piece is rendered
 *   here, the browser loads the account's own data (/api/join/state) and picks what to show.
 * - otherwise: decided here from the session (the per-request /join, kept as a fallback).
 */
export async function JoinView({
  locale,
  signedIn,
  deferred = false,
}: {
  locale: Locale;
  signedIn: boolean;
  deferred?: boolean;
}) {
  const t = await getTranslations("Join");
  const tc = await getTranslations("Countdown");
  const tProfile = await getTranslations("Me.profile");
  const [state, settings] = await Promise.all([getRecruitmentState(locale), getSiteSettings()]);
  const personal = deferred
    ? undefined
    : signedIn
      ? await loadJoinPersonal(locale)
      : ({ signedIn: false } as const);
  const open = state.phase === "open" ? state : null;
  const facts: JoinFacts = {
    phase: state.phase,
    open: open ? { id: open.period.id, intake: open.intake } : null,
  };
  // Only the pieces this page can show (one screen when the account is known here).
  const screens = personal ? [decideJoinScreen(facts, personal)] : possibleJoinScreens(facts);
  const heroKeys = new Set<JoinHeroKey>(screens.map((s) => s.hero));
  const mainKeys = new Set<JoinMainKey>(screens.map((s) => s.main));
  if (mainKeys.has("closedWithLatest")) mainKeys.add("closed");

  const labels = {
    days: tc("days"),
    hours: tc("hours"),
    minutes: tc("minutes"),
    seconds: tc("seconds"),
  };
  const signInHref = `${SIGN_IN_PATH}?redirect_url=${encodeURIComponent(
    `${locale === "en" ? "/en" : ""}/join`,
  )}`;

  const aside = (
    <aside className="space-y-4">
      {open && (
        <div className="rounded-3xl bg-surface-2 p-6 ring-1 ring-border">
          <h2 className="mb-2 flex items-center gap-2 font-bold">
            <CalendarClock className="size-5 text-on-accent dark:text-link" aria-hidden="true" />
            {t("openUntil", { date: formatDate(locale, open.closesAt, "long") })}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("timeLeft")}: <Countdown to={open.closesAt} labels={labels} compact />
          </p>
          {open.placesLeft !== null && open.intake === "accept" && (
            <p className="mt-2 flex items-center gap-2 text-sm font-semibold">
              <Users className="size-4 text-muted-foreground" aria-hidden="true" />
              {t("placesLeft", { count: open.placesLeft })}
            </p>
          )}
        </div>
      )}
      <div className="rounded-3xl bg-sky p-6 text-on-accent">
        <h2 className="mb-4 text-xl font-bold">{t("whyTitle")}</h2>
        <ul className="space-y-3">
          {(t.raw("why") as string[]).map((w) => (
            <li key={w} className="flex gap-3">
              <Check className="mt-0.5 size-5 shrink-0 text-link" aria-hidden="true" />
              <span>{w}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-3xl bg-surface-2 p-6 ring-1 ring-border">
        <h2 className="mb-2 flex items-center gap-2 font-bold">
          <ShieldCheck className="size-5 text-link" aria-hidden="true" />
          {t("privacyTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("privacy", { days: settings.membership.rejectedRetentionDays })}
        </p>
      </div>
    </aside>
  );

  const closedBlock =
    state.phase === "closed" && state.next ? (
      <Notice
        icon={CalendarClock}
        tone="primary"
        title={state.next.name}
        body={t("opensOn", {
          date: `${formatDate(locale, state.next.opensAt, "long")} ${formatDate(locale, state.next.opensAt, "time")}`,
        })}
      >
        <div className="w-full max-w-md">
          <Countdown to={state.next.opensAt} labels={labels} />
        </div>
      </Notice>
    ) : (
      <Notice
        icon={Lock}
        tone="muted"
        title={open ? t("fullTitle") : t("closedTitle")}
        body={open ? t("fullHint") : t("closedHint")}
      >
        <Button asChild>
          <Link href="/events">{t("seeEvents")}</Link>
        </Button>
      </Notice>
    );

  const memberNotice = (admin: boolean) => (
    <Notice
      icon={CheckCircle2}
      tone="success"
      title={admin ? t("adminTitle") : t("memberTitle")}
      body={admin ? t("adminBody") : t("memberBody")}
    >
      <MemberAreaLink href={admin ? "/admin" : `${locale === "en" ? "/en" : ""}/me`}>
        {admin ? t("goToAdmin") : t("goToMe")}
      </MemberAreaLink>
    </Notice>
  );

  const allNotices: Partial<Record<JoinMainKey, () => React.ReactNode>> = {
    signInFirst: () => (
      <Notice
        icon={LogIn}
        tone="primary"
        title={t("signInFirstTitle")}
        body={t("signInFirstBody")}
        logo={<BrandLockup variant="stacked" height={140} />}
      >
        <Button asChild size="lg">
          <Link href={signInHref}>
            <LogIn /> {t("signInToApply")}
          </Link>
        </Button>
      </Notice>
    ),
    closed: () => closedBlock,
    member: () => memberNotice(false),
    admin: () => memberNotice(true),
    blocked: () => (
      <Notice icon={Ban} tone="danger" title={t("blockedTitle")} body={t("blockedBody")}>
        <Button asChild variant="outline">
          <Link href="/support#contact-us">{t("contactUs")}</Link>
        </Button>
      </Notice>
    ),
  };
  const notices = Object.fromEntries(
    [...mainKeys].flatMap((k) => {
      const render = allNotices[k];
      return render ? [[k, render()]] : [];
    }),
  ) as Partial<Record<JoinMainKey, React.ReactNode>>;

  const heroTitle = {
    title: t("title"),
    statusTitle: t("statusTitle"),
    fullTitle: t("fullTitle"),
    closedTitle: t("closedTitle"),
  };
  const heroDescription = {
    intro: open ? open.intro || t("description") : t("description"),
    closed: state.phase === "closed" ? state.message || t("closedBody") : t("description"),
    default: t("description"),
  };
  const heroes = Object.fromEntries(
    [...heroKeys].map((key) => {
      const [title, description] = key.split(":") as [
        keyof typeof heroTitle,
        keyof typeof heroDescription,
      ];
      return [
        key,
        <PageHero
          key={key}
          eyebrow={open?.name || t("eyebrow")}
          title={heroTitle[title]}
          description={heroDescription[description]}
        />,
      ];
    }),
  ) as Partial<Record<JoinHeroKey, React.ReactNode>>;

  const form =
    open && mainKeys.has("form")
      ? {
          helpOptions: settings.helpOptions.map((o) => ({
            key: o.key,
            label: pick(locale, o.label, o.labelEn),
          })),
          classes: open.period.classes.map(normalizeClass),
          questions: open.questions,
          waitlist: open.intake === "waitlist",
        }
      : null;

  return (
    <JoinScreen
      facts={facts}
      personal={personal}
      heroes={heroes}
      notices={notices}
      aside={aside}
      form={form}
      profileLabel={tProfile("link")}
    />
  );
}
