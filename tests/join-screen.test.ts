/**
 * /join's choice of screen (lib/recruitment/join-screen.ts), now made in the browser for signed-in
 * accounts: the same results as the per-request page had, for every kind of account.
 */
import { describe, expect, test } from "bun:test";
import {
  decideJoinScreen,
  possibleJoinScreens,
  type JoinApplication,
  type JoinFacts,
  type JoinPersonal,
} from "@/lib/recruitment/join-screen";

const open: JoinFacts = { phase: "open", open: { id: "p1", intake: "accept" } };
const full: JoinFacts = { phase: "open", open: { id: "p1", intake: "full" } };
const closed: JoinFacts = { phase: "closed", open: null };
const app = (periodId: string): JoinApplication => ({
  periodId,
  periodName: "",
  status: "pending",
  decisionMessage: null,
  createdAt: "2026-11-01T00:00:00.000Z",
});
const account = (over: Partial<Extract<JoinPersonal, { signedIn: true }>> = {}): JoinPersonal => ({
  signedIn: true,
  role: null,
  applyBlocked: false,
  email: "a@example.org",
  defaultName: "",
  applications: [],
  ...over,
});

describe("decideJoinScreen", () => {
  test("visitors: sign in while open, the closed notice otherwise", () => {
    expect(decideJoinScreen(open, { signedIn: false })).toEqual({
      hero: "title:intro",
      main: "signInFirst",
    });
    expect(decideJoinScreen(full, { signedIn: false })).toEqual({
      hero: "fullTitle:intro",
      main: "closed",
    });
    expect(decideJoinScreen(closed, { signedIn: false })).toEqual({
      hero: "closedTitle:closed",
      main: "closed",
    });
  });

  test("members and admins: their own notice, whatever the period", () => {
    expect(decideJoinScreen(open, account({ role: "member" }))).toEqual({
      hero: "statusTitle:default",
      main: "member",
    });
    expect(decideJoinScreen(closed, account({ role: "admin" })).main).toBe("admin");
  });

  test("applicants: form, status of this period, blocked, closed with the latest decision", () => {
    expect(decideJoinScreen(open, account())).toEqual({ hero: "title:intro", main: "form" });
    const status = decideJoinScreen(open, account({ applications: [app("p1")] }));
    expect(status.main).toBe("status");
    expect(status.hero).toBe("statusTitle:default");
    expect(status.application?.periodId).toBe("p1");
    // Applied already: the status even when blocked or full.
    expect(
      decideJoinScreen(full, account({ applications: [app("p1")], applyBlocked: true })).main,
    ).toBe("status");
    expect(decideJoinScreen(open, account({ applyBlocked: true })).main).toBe("blocked");
    const older = decideJoinScreen(closed, account({ applications: [app("p0")] }));
    expect(older.main).toBe("closedWithLatest");
    expect(older.application?.periodId).toBe("p0");
    expect(decideJoinScreen(full, account()).main).toBe("closed");
  });

  test("the cached page pre-renders every screen the browser can pick", () => {
    for (const facts of [open, full, closed]) {
      const heroes = new Set(possibleJoinScreens(facts).map((s) => s.hero));
      const mains = new Set(possibleJoinScreens(facts).map((s) => s.main));
      for (const personal of [
        { signedIn: false } as const,
        account(),
        account({ role: "member" }),
        account({ role: "admin" }),
        account({ applyBlocked: true }),
        account({ applications: [app("p1")] }),
        account({ applications: [app("p0")] }),
        account({ applications: [app("p0"), app("p1")], applyBlocked: true }),
      ]) {
        const c = decideJoinScreen(facts, personal);
        expect(heroes.has(c.hero)).toBe(true);
        expect(mains.has(c.main)).toBe(true);
      }
    }
  });
});
