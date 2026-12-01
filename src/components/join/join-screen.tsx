"use client";

import { useAuth } from "@clerk/nextjs";
import { Check, CheckCircle2, Hourglass, ListOrdered, XCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { JoinForm, type JoinFormProps } from "@/components/forms/join-form";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { formatDate } from "@/lib/dates/format";
import {
  decideJoinScreen,
  type JoinApplication,
  type JoinFacts,
  type JoinHeroKey,
  type JoinMainKey,
  type JoinPersonal,
} from "@/lib/recruitment/join-screen";
import type { PublicStatus } from "@/lib/recruitment/logic";
import { cn } from "@/lib/utils";

const statusStyle: Record<PublicStatus, { icon: typeof Check; tone: string }> = {
  pending: { icon: Hourglass, tone: "bg-sky text-on-accent" },
  accepted: { icon: CheckCircle2, tone: "bg-success-soft text-success" },
  rejected: { icon: XCircle, tone: "bg-muted text-muted-foreground" },
  waitlist: { icon: ListOrdered, tone: "bg-warning-soft text-warning" },
};

/** The applicant's own application: public status + the admin's optional message. */
function StatusCard({ app, profileLabel }: { app: JoinApplication; profileLabel: string }) {
  const t = useTranslations("Join");
  const locale = useLocale() as Locale;
  const status = app.status;
  const { icon: Icon, tone } = statusStyle[status];
  const steps = status === "pending" ? (t.raw("pendingSteps") as string[]) : [];
  return (
    <section
      aria-labelledby="my-status"
      className="flex flex-col items-start space-y-5 rounded-3xl bg-card p-6 ring-1 ring-border sm:p-8"
    >
      <div className="flex items-start gap-4">
        <span className={cn("flex size-14 shrink-0 items-center justify-center rounded-2xl", tone)}>
          <Icon className="size-7" aria-hidden="true" />
        </span>
        <div>
          <p className="text-base text-muted-foreground sm:text-sm">
            {app.periodName ? `${app.periodName} · ` : ""}
            {t("submittedOn", { date: formatDate(locale, app.createdAt, "long") })}
          </p>
          <h2 id="my-status" className="text-2xl font-bold">
            {t(`status.${status}`)}
          </h2>
          <p className="mt-1 text-muted-foreground">{t(`statusBody.${status}`)}</p>
        </div>
      </div>
      {app.decisionMessage && (
        <blockquote className="w-full rounded-2xl bg-surface-2 p-4 text-sm whitespace-pre-line ring-1 ring-border">
          <p className="mb-1 font-semibold">{t("messageFromClub")}</p>
          {app.decisionMessage}
        </blockquote>
      )}
      <div className="flex flex-wrap gap-3">
        {status !== "accepted" && (
          <Button asChild variant="outline">
            <Link href="/events">{t("seeEvents")}</Link>
          </Button>
        )}
        <Button asChild variant="ghost">
          <Link href="/me/profile" prefetch={false}>
            {profileLabel}
          </Link>
        </Button>
      </div>
      {steps.length > 0 && (
        <ol className="space-y-3">
          {steps.map((step, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted font-bold">
                {i + 1}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** The form's settings for the open period (the same for everyone). */
type FormSettings = Omit<JoinFormProps, "accountEmail" | "defaultName" | "onSubmitted">;

type Props = {
  facts: JoinFacts;
  /** Known on the server (signed-out view) or undefined: loaded here for the signed-in account. */
  personal?: JoinPersonal;
  /** Pre-rendered pieces (server components), by the keys decideJoinScreen picks from. */
  heroes: Partial<Record<JoinHeroKey, React.ReactNode>>;
  notices: Partial<Record<JoinMainKey, React.ReactNode>>;
  aside: React.ReactNode;
  form: FormSettings | null;
  profileLabel: string;
};

/**
 * /join: the hero, the main block and the side panel. Signed-in accounts get the cached page
 * plus their own data from /api/join/state (Free plan: no per-account render of the page).
 */
export function JoinScreen({ facts, personal, heroes, notices, aside, form, profileLabel }: Props) {
  const t = useTranslations("Join");
  const te = useTranslations("Errors");
  const locale = useLocale();
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const deferred = personal === undefined;
  const [loaded, setLoaded] = useState<JoinPersonal | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!deferred || !isLoaded || !isSignedIn) return;
    let alive = true;
    (async () => {
      try {
        const token = await getToken();
        const res = await fetch(`/api/join/state?locale=${locale}`, {
          headers: token ? { authorization: `Bearer ${token}` } : {},
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`join state ${res.status}`);
        const data = (await res.json()) as JoinPersonal;
        if (alive) {
          setLoaded(data);
          setFailed(false);
        }
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [deferred, isLoaded, isSignedIn, getToken, locale, attempt]);

  // Clerk found no session (an old cookie): the visitor view.
  const current: JoinPersonal | undefined =
    personal ?? (deferred && isLoaded && !isSignedIn ? { signedIn: false } : loaded);
  const choice = current ? decideJoinScreen(facts, current) : null;

  let main: React.ReactNode;
  if (failed && !choice) {
    main = (
      <div
        role="alert"
        className="flex flex-col items-center gap-5 rounded-3xl bg-card p-6 text-center ring-1 ring-border sm:p-10"
      >
        <p className="max-w-md text-muted-foreground">{t("loadError")}</p>
        <Button
          variant="outline"
          onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        >
          {te("retry")}
        </Button>
      </div>
    );
  } else if (!choice) {
    main = <MainSkeleton label={t("loading")} />;
  } else if (choice.main === "status" && choice.application) {
    main = <StatusCard app={choice.application} profileLabel={profileLabel} />;
  } else if (choice.main === "closedWithLatest" && choice.application) {
    main = (
      <div className="space-y-6">
        <StatusCard app={choice.application} profileLabel={profileLabel} />
        {notices.closed}
      </div>
    );
  } else if (choice.main === "form" && form && current?.signedIn) {
    main = (
      <div className="rounded-3xl bg-card p-5 ring-1 ring-border sm:p-8">
        <JoinForm
          {...form}
          accountEmail={current.email}
          defaultName={current.defaultName}
          // The page is the same for everyone: reload this account's state, not the page.
          onSubmitted={deferred ? () => setAttempt((n) => n + 1) : undefined}
        />
      </div>
    );
  } else {
    main = notices[choice.main] ?? notices.closed;
  }

  // Every hero this page can show, stacked in one grid cell: the tallest sets the height, so
  // nothing moves when the account's data picks one (only one when it is known on the server).
  const heroKeys = Object.keys(heroes) as JoinHeroKey[];
  const hero =
    heroKeys.length === 1 ? (
      heroes[heroKeys[0]!]
    ) : (
      <div className="grid">
        {heroKeys.map((k) => {
          const shown = choice?.hero === k;
          return (
            <div
              key={k}
              className={cn("[grid-area:1/1]", !shown && "invisible")}
              aria-hidden={shown ? undefined : true}
              inert={shown ? undefined : true}
            >
              {heroes[k]}
            </div>
          );
        })}
      </div>
    );

  return (
    <>
      {hero}
      <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-8 py-10 sm:py-14 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div>{main}</div>
        {aside}
      </div>
    </>
  );
}

const bar = "rounded-full bg-surface-2 motion-safe:animate-pulse";

function MainSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-busy="true"
      data-testid="join-loading"
      className="flex flex-col items-center gap-5 rounded-3xl bg-card p-6 ring-1 ring-border sm:p-10"
    >
      <span className="sr-only">{label}</span>
      <div
        aria-hidden="true"
        className="size-16 rounded-3xl bg-surface-2 motion-safe:animate-pulse"
      />
      <div aria-hidden="true" className={`h-7 w-56 ${bar}`} />
      <div aria-hidden="true" className={`h-5 w-72 max-w-full ${bar}`} />
      <div aria-hidden="true" className={`h-12 w-48 ${bar}`} />
    </div>
  );
}
