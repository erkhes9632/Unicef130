"use client";

import { Award, CalendarCheck, CalendarDays, Clock, MapPin, UserRound, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect } from "react";
import { saveMyProfile } from "@/app/[locale]/me/actions";
import { PageHero } from "@/components/common/page-hero";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { formatDate, formatNumber } from "@/lib/dates/format";
import { activeProgress } from "@/lib/members/logic";
import type { MeState } from "@/lib/members/me-state";
import { schoolYearOf } from "@/lib/school-year";
import { cn } from "@/lib/utils";
import { DeleteMyAccount, SignupButton, useMeState } from "./me-client";
import { ProfileForm, type ProfileFormLabels } from "./profile-form";

/**
 * The member area's pages (/me, /me/profile, /me/certificate) are cached HTML, the same for
 * everyone (Free plan: no per-person render); these draw them from the person's own data
 * (/api/me). The proxy already sent visitors without a session to sign in; an account without
 * the right role is sent on here, like the old per-request guards did.
 */
type Signed = Extract<MeState, { signedIn: true }>;

function useGate(state: MeState | undefined, needsRole: boolean) {
  const locale = useLocale();
  const prefix = locale === "en" ? "/en" : "";
  const target =
    state && !state.signedIn
      ? `${prefix}/sign-in`
      : state?.signedIn && needsRole && !state.role
        ? `${prefix}/join`
        : null;
  useEffect(() => {
    if (target) window.location.replace(target);
  }, [target]);
  return target !== null;
}

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("Me");
  const te = useTranslations("Errors");
  return (
    <div className="container-page py-10 sm:py-14">
      <div
        role="alert"
        className="flex flex-col items-center gap-5 rounded-3xl bg-card p-6 text-center ring-1 ring-border sm:p-10"
      >
        <p className="max-w-md text-muted-foreground">{t("loadError")}</p>
        <Button variant="outline" onClick={onRetry}>
          {te("retry")}
        </Button>
      </div>
    </div>
  );
}

const bar = "rounded-full bg-surface-2 motion-safe:animate-pulse";

/** Same boxes as the loaded page (hero + cards), so nothing jumps when the data arrives. */
function PageSkeleton({ label, aside = true }: { label: string; aside?: boolean }) {
  const card = "rounded-3xl bg-card p-6 ring-1 ring-border space-y-4";
  return (
    <div role="status" aria-busy="true" data-testid="me-loading">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="container-page pt-14 pb-6">
        <div className={`mb-3.5 h-5 w-32 ${bar}`} />
        <div className="flex max-w-3xl flex-col gap-4">
          <div className={`h-12 w-2/3 sm:h-14 ${bar}`} />
          <div className={`h-6 w-full max-w-[640px] ${bar}`} />
        </div>
      </div>
      <div
        aria-hidden="true"
        className={cn(
          "container-page grid gap-6 py-10 sm:py-14",
          aside && "lg:grid-cols-[1fr_22rem]",
        )}
      >
        <div className="space-y-6">
          {[0, 1].map((i) => (
            <div key={i} className={card}>
              <div className={`h-7 w-48 ${bar}`} />
              <div className={`h-5 w-full ${bar}`} />
              <div className={`h-5 w-5/6 ${bar}`} />
              <div className={`h-12 w-40 ${bar}`} />
            </div>
          ))}
        </div>
        {aside && <div className="h-56 rounded-3xl bg-surface-2 motion-safe:animate-pulse" />}
      </div>
    </div>
  );
}

/** «Миний мэдээлэл» (the same card as before; the form and its action are unchanged). */
function ProfileSection({
  state,
  labels,
  onSaved,
  className,
}: {
  state: Signed;
  labels: ProfileLabels;
  onSaved: () => void;
  className?: string;
}) {
  if (!state.profile) return null;
  return (
    <section
      id="profile"
      aria-labelledby="me-profile"
      className={cn("scroll-mt-24 space-y-4 rounded-3xl bg-card p-6 ring-1 ring-border", className)}
    >
      <h2 id="me-profile" className="flex items-center gap-2 text-xl font-bold">
        <UserRound className="size-5 text-link" aria-hidden="true" />
        {labels.title}
      </h2>
      <p className="text-sm text-muted-foreground">{labels.intro}</p>
      <ProfileForm
        action={saveMyProfile}
        initial={state.profile.initial}
        email={state.profile.email}
        classes={state.profile.classes}
        classRequired={state.profile.classRequired}
        labels={labels}
        onSaved={onSaved}
      />
    </section>
  );
}

export type ProfileLabels = ProfileFormLabels & { title: string; intro: string; pageTitle: string };

/** /me: hours, profile, events, member card, account. */
export function MeScreen({
  profileLabels,
  noMemberRecord,
}: {
  profileLabels: ProfileLabels;
  /** Pre-rendered side card for accounts without a member record (the club logo). */
  noMemberRecord: React.ReactNode;
}) {
  const t = useTranslations("Me");
  const locale = useLocale() as Locale;
  const { state, failed, reload } = useMeState();
  const leaving = useGate(state, true);
  if (failed) return <LoadFailed onRetry={reload} />;
  if (!state || !state.signedIn || leaving || !state.page)
    return <PageSkeleton label={t("loading")} />;

  const page = state.page;
  const year = schoolYearOf(new Date());
  const thisYear = page.totals.find((y) => y.schoolYear === year)?.hours ?? 0;
  const threshold = state.activeMemberHours;
  const progress = activeProgress(thisYear, threshold);
  const hours = (n: number) => t("hours", { n: formatNumber(n) });
  const name = page.member?.name ?? state.name;

  return (
    <>
      <PageHero
        eyebrow={t("eyebrow")}
        title={name ? t("greeting", { name }) : t("title")}
        description={t("intro")}
      />
      <div className="container-page grid gap-6 py-10 sm:py-14 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          {/* Hours belong to a member record (admins don't need one). */}
          {page.member && (
            <section
              aria-labelledby="me-hours"
              className="space-y-4 rounded-3xl bg-card p-6 ring-1 ring-border"
            >
              <h2 id="me-hours" className="flex items-center gap-2 text-xl font-bold">
                <Clock className="size-5 text-link" aria-hidden="true" />
                {t("hoursTitle")}
              </h2>
              <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
                <p>
                  <span className="block font-heading text-4xl font-bold">{hours(thisYear)}</span>
                  <span className="text-sm text-muted-foreground">{t("thisYear", { year })}</span>
                </p>
                {page.totals
                  .filter((y) => y.schoolYear !== year)
                  .map((y) => (
                    <p key={y.schoolYear} className="text-sm">
                      <span className="font-bold">{hours(y.hours)}</span>{" "}
                      <span className="text-muted-foreground">{y.schoolYear}</span>
                    </p>
                  ))}
              </div>
              {progress !== null && threshold && (
                <div>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="font-semibold">{t("activeGoal")}</span>
                    <span>
                      {formatNumber(thisYear)} / {formatNumber(threshold)}
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuenow={progress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={t("activeGoal")}
                    className="h-3 overflow-hidden rounded-sm bg-muted"
                  >
                    <div className="h-full rounded-sm bg-link" style={{ width: `${progress}%` }} />
                  </div>
                  {progress >= 100 && (
                    <p className="mt-2 text-sm font-semibold text-success">{t("activeReached")}</p>
                  )}
                </div>
              )}
              {page.totals.some((y) => y.hours > 0) && (
                <Link
                  href="/me/certificate"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-link underline"
                >
                  <Award className="size-4" aria-hidden="true" /> {t("certificate")}
                </Link>
              )}
              {page.history.length === 0 && !page.importedTotal ? (
                <p className="text-sm text-muted-foreground">{t("noHours")}</p>
              ) : (
                <ul className="divide-y text-sm">
                  {page.history.map((h) => (
                    <li key={h.id} className="flex justify-between gap-3 py-2">
                      <span>
                        {h.event ?? (h.note || t("hoursEntry"))}
                        <span className="block text-xs text-muted-foreground">
                          {formatDate(locale, h.date, "long")}
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold">{hours(h.hours)}</span>
                    </li>
                  ))}
                  {page.importedTotal && (
                    <li className="flex justify-between gap-3 py-2">
                      <span>{t("importedTotal", { year: page.importedTotal.schoolYear })}</span>
                      <span className="shrink-0 font-semibold">
                        {hours(page.importedTotal.hours)}
                      </span>
                    </li>
                  )}
                </ul>
              )}
            </section>
          )}

          <ProfileSection state={state} labels={profileLabels} onSaved={reload} />

          <section
            aria-labelledby="me-events"
            className="space-y-4 rounded-3xl bg-card p-6 ring-1 ring-border"
          >
            <h2 id="me-events" className="flex items-center gap-2 text-xl font-bold">
              <CalendarDays className="size-5 text-link" aria-hidden="true" />
              {t("upcomingTitle")}
            </h2>
            {page.upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noUpcoming")}</p>
            ) : (
              <ul className="space-y-3">
                {page.upcoming.map((e) => (
                  <li
                    key={e.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-muted/50 p-4"
                  >
                    <div className="min-w-0">
                      <Link href={`/events/${e.slug}`} className="font-bold hover:underline">
                        {e.title}
                      </Link>
                      <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                        <span>
                          {formatDate(locale, e.startsAt, "long")}{" "}
                          {formatDate(locale, e.startsAt, "time")}
                        </span>
                        {e.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3" aria-hidden="true" /> {e.location}
                          </span>
                        )}
                        {e.placesLeft !== null && (
                          <span>{t("placesLeft", { count: e.placesLeft })}</span>
                        )}
                      </p>
                      {e.myStatus === "registered" && (
                        <p className="mt-1 text-xs font-semibold text-success">
                          {t("youAreRegistered")}
                        </p>
                      )}
                      {e.myStatus === "waitlist" && (
                        <p className="mt-1 text-xs font-semibold text-warning">
                          {t("youAreWaitlisted")}
                        </p>
                      )}
                    </div>
                    <SignupButton
                      eventId={e.id}
                      status={e.myStatus}
                      open={e.open}
                      onDone={reload}
                    />
                  </li>
                ))}
              </ul>
            )}
            {page.attended.length > 0 && (
              <>
                <h3 className="flex items-center gap-2 pt-2 font-bold">
                  <CalendarCheck className="size-4" aria-hidden="true" /> {t("attendedTitle")}
                </h3>
                <ul className="divide-y text-sm">
                  {page.attended.map((e) => (
                    <li key={e.id} className="flex justify-between gap-3 py-2">
                      <Link href={`/events/${e.slug}`} className="hover:underline">
                        {e.title}
                      </Link>
                      <span className="text-muted-foreground">
                        {formatDate(locale, e.startsAt, "long")}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>

        <aside className="space-y-4">
          {page.member ? (
            <section
              aria-labelledby="me-member"
              className="space-y-4 rounded-3xl bg-sky p-6 text-on-accent"
            >
              <h2 id="me-member" className="flex items-center gap-2 font-bold">
                <Users className="size-5 text-link" aria-hidden="true" />
                {t("memberTitle")}
              </h2>
              <dl className="space-y-2 text-sm">
                {page.member.team && (
                  <div>
                    <dt className="text-muted-foreground">{t("team")}</dt>
                    <dd className="font-semibold">{page.member.team}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-muted-foreground">{t("memberSince")}</dt>
                  <dd className="font-semibold">
                    {page.member.schoolYear ?? formatDate(locale, page.member.since, "long")}
                  </dd>
                </div>
              </dl>
              <p className="text-xs text-muted-foreground">{t("teamHint")}</p>
            </section>
          ) : (
            // An admin needs no member record: no warning for them.
            state.role !== "admin" && noMemberRecord
          )}
          <section aria-labelledby="me-account" className="space-y-3 rounded-3xl bg-muted/60 p-6">
            <h2 id="me-account" className="font-bold">
              {t("accountTitle")}
            </h2>
            <p className="text-sm text-muted-foreground">{state.email}</p>
            <DeleteMyAccount
              disabledReason={state.role === "admin" ? t("adminCannotDelete") : undefined}
            />
          </section>
        </aside>
      </div>
    </>
  );
}

/** /me/profile: «Миний мэдээлэл» for every signed-in person, applicants included. */
export function ProfileScreen({
  profileLabels,
  back,
}: {
  profileLabels: ProfileLabels;
  back: string;
}) {
  const t = useTranslations("Me");
  const { state, failed, reload } = useMeState();
  const leaving = useGate(state, false);
  if (failed) return <LoadFailed onRetry={reload} />;
  return (
    <>
      <PageHero title={profileLabels.pageTitle} description={profileLabels.intro} />
      <div className="container-page max-w-2xl space-y-6 py-10 sm:py-14">
        {!state || !state.signedIn || leaving ? (
          <div
            role="status"
            aria-busy="true"
            data-testid="me-loading"
            className="h-[34rem] rounded-3xl bg-card ring-1 ring-border motion-safe:animate-pulse"
          >
            <span className="sr-only">{t("loading")}</span>
          </div>
        ) : (
          <ProfileSection state={state} labels={profileLabels} onSaved={reload} />
        )}
        <Button asChild variant="outline">
          <Link href={state?.signedIn && state.role ? "/me" : "/join"}>← {back}</Link>
        </Button>
      </div>
    </>
  );
}

/** /me/certificate: the member's participation certificate (print or save as PDF). */
export function CertificateScreen({
  clubName,
  logo,
  printButton,
}: {
  clubName: string;
  /** Pre-rendered club logo (light file: white paper in every theme and in print). */
  logo: React.ReactNode;
  printButton: React.ReactNode;
}) {
  const t = useTranslations("Certificate");
  const tm = useTranslations("Me");
  const locale = useLocale() as Locale;
  const { state, failed, reload } = useMeState();
  const leaving = useGate(state, true);
  if (failed) return <LoadFailed onRetry={reload} />;
  if (!state || !state.signedIn || leaving || !state.page)
    return (
      <div
        // Distinct keys: a reused placeholder node that changes shape counts as a layout shift.
        key="loading"
        role="status"
        aria-busy="true"
        data-testid="me-loading"
        className="container-page flex flex-col items-center gap-6 py-10"
      >
        <span className="sr-only">{tm("loading")}</span>
        {/* The print / years / back row, then the paper (same boxes as the certificate). */}
        <div
          aria-hidden="true"
          className={`h-[42px] w-64 print:hidden pointer-coarse:h-11 ${bar}`}
        />
        <div
          aria-hidden="true"
          className="aspect-[1.414] w-full max-w-4xl rounded-2xl bg-surface-2 motion-safe:animate-pulse"
        />
      </div>
    );

  const page = state.page;
  const asked = new URLSearchParams(window.location.search).get("year");
  const year =
    asked && page.totals.some((y) => y.schoolYear === asked)
      ? asked
      : (page.totals[0]?.schoolYear ?? schoolYearOf(new Date()));
  const hours = page.totals.find((y) => y.schoolYear === year)?.hours ?? 0;

  if (!page.member || hours <= 0) {
    // Keeps the room the placeholder had (the paper), so the footer doesn't jump up.
    return (
      <div key="nothing" className="container-page grid py-10">
        <div
          aria-hidden="true"
          className="invisible flex flex-col items-center gap-6 [grid-area:1/1]"
        >
          <div className="h-[42px] pointer-coarse:h-11" />
          <div className="aspect-[1.414] w-full max-w-4xl" />
        </div>
        <div className="pt-6 text-center [grid-area:1/1]">
          <h1 className="mb-3 text-3xl font-bold">{t("heading")}</h1>
          <p className="text-muted-foreground">{t("nothing")}</p>
          <Link
            href="/me"
            className="mt-4 inline-flex min-h-11 items-center font-semibold underline"
          >
            {t("back")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div
      key="certificate"
      className="container-page flex flex-col items-center gap-6 py-10 print:p-0"
    >
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        {printButton}
        {page.totals.length > 1 && (
          <nav aria-label={t("years")} className="flex gap-2 text-sm">
            {page.totals.map((y) => (
              // A full load (the year is read from the address on this cached page).
              <a
                key={y.schoolYear}
                href={`${locale === "en" ? "/en" : ""}/me/certificate?year=${encodeURIComponent(y.schoolYear)}`}
                aria-current={y.schoolYear === year ? "page" : undefined}
                className="rounded-lg px-3 py-1 ring-1 ring-border aria-[current=page]:bg-sky aria-[current=page]:text-on-accent"
              >
                {y.schoolYear}
              </a>
            ))}
          </nav>
        )}
        <Link href="/me" className="text-sm underline">
          {t("back")}
        </Link>
      </div>

      <article className="paper-light flex aspect-[1.414] w-full max-w-4xl flex-col items-center justify-between rounded-2xl border-8 border-double border-sky bg-card p-8 text-center text-foreground sm:p-12 print:max-w-none print:rounded-none print:shadow-none">
        {logo}
        <div className="space-y-4">
          <p className="text-sm font-bold text-on-accent">{clubName}</p>
          <h1 className="font-heading text-3xl font-bold sm:text-5xl">{t("heading")}</h1>
          <p className="text-lg">{t("awardedTo")}</p>
          <p className="font-heading text-3xl font-bold sm:text-4xl">{page.member.name}</p>
          <p className="mx-auto max-w-2xl text-lg leading-relaxed">
            {t("body", { year, hours: formatNumber(hours) })}
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-10 pt-6 text-sm">
          <div className="border-t border-muted-foreground pt-2">{t("signLeader")}</div>
          <div className="border-t border-muted-foreground pt-2">{t("signAdvisor")}</div>
        </div>
        <p className="text-xs text-muted-foreground">
          {t("issued", { date: formatDate(locale, new Date(), "long") })}
        </p>
      </article>
    </div>
  );
}
