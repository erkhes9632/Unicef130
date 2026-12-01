/**
 * What /join shows (pure, shared by the server and the browser). The page itself is the same
 * for everyone — cached HTML with every piece pre-rendered (hero texts, notices, side panel) —
 * and the account's own data (`JoinPersonal`, from /api/join/state) picks which pieces to show.
 * Signed-out visitors get it decided on the server (`{ signedIn: false }`).
 */
import { joinView, type Intake, type PublicStatus } from "./logic";

/** The account's own application, as the applicant may see it (public status only). */
export type JoinApplication = {
  periodId: string | null;
  periodName: string;
  status: PublicStatus;
  decisionMessage: string | null;
  createdAt: string;
};

export type JoinPersonal =
  | { signedIn: false }
  | {
      signedIn: true;
      role: "admin" | "member" | null;
      applyBlocked: boolean;
      /** Shown in the form, not asked. */
      email: string;
      /** Prefilled when the account's name is already written in Cyrillic. */
      defaultName: string;
      /** Newest first. */
      applications: JoinApplication[];
    };

/** The recruitment facts the choice depends on (the same for everyone). */
export type JoinFacts = {
  phase: "open" | "closed";
  open: { id: string; intake: Intake } | null;
};

export type JoinHeroKey = `${"title" | "statusTitle" | "fullTitle" | "closedTitle"}:${
  "intro" | "closed" | "default"}`;

export type JoinMainKey =
  | "signInFirst"
  | "closed"
  | "member"
  | "admin"
  | "status"
  | "blocked"
  | "form"
  | "closedWithLatest";

export type JoinScreenChoice = {
  hero: JoinHeroKey;
  main: JoinMainKey;
  /** The application to show ("status": this period's; "closedWithLatest": the newest). */
  application?: JoinApplication;
};

export function decideJoinScreen(facts: JoinFacts, personal: JoinPersonal): JoinScreenChoice {
  const { open } = facts;
  const canApplyNow = open !== null && open.intake !== "full";
  const me = personal.signedIn ? personal : null;
  const view = me
    ? joinView({
        role: me.role,
        applyBlocked: me.applyBlocked,
        open,
        appliedPeriodIds: me.applications.map((a) => a.periodId),
      })
    : null;
  const current = open ? me?.applications.find((a) => a.periodId === open.id) : undefined;

  const title =
    view === "form" || (!me && canApplyNow)
      ? "title"
      : view === "status" || view === "member"
        ? "statusTitle"
        : open
          ? "fullTitle"
          : "closedTitle";
  const description =
    open && (view === "form" || !me) ? "intro" : facts.phase === "closed" ? "closed" : "default";
  const hero: JoinHeroKey = `${title}:${description}`;

  if (!me) return { hero, main: canApplyNow ? "signInFirst" : "closed" };
  if (view === "member") return { hero, main: me.role === "admin" ? "admin" : "member" };
  if (view === "status" && current) return { hero, main: "status", application: current };
  if (view === "blocked") return { hero, main: "blocked" };
  if (view === "form" && open) return { hero, main: "form" };
  const latest = me.applications[0];
  return latest
    ? { hero, main: "closedWithLatest", application: latest }
    : { hero, main: "closed" };
}

const sampleApp = (periodId: string | null): JoinApplication => ({
  periodId,
  periodName: "",
  status: "pending",
  decisionMessage: null,
  createdAt: "",
});

/**
 * Every screen /join can show for these facts (the cached page pre-renders these pieces; the
 * browser then picks one for the signed-in account).
 */
export function possibleJoinScreens(facts: JoinFacts): JoinScreenChoice[] {
  const account = (over: Partial<Extract<JoinPersonal, { signedIn: true }>>): JoinPersonal => ({
    signedIn: true,
    role: null,
    applyBlocked: false,
    email: "",
    defaultName: "",
    applications: [],
    ...over,
  });
  return [
    { signedIn: false } as const,
    account({ role: "member" }),
    account({ role: "admin" }),
    account({}),
    account({ applyBlocked: true }),
    account({ applications: [sampleApp(facts.open?.id ?? null)] }),
    account({ applications: [sampleApp("older-period")] }),
  ].map((p) => decideJoinScreen(facts, p));
}
