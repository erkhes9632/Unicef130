import "server-only";
import type { Locale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth/session";
import { pick } from "@/lib/data/localize";
import { listMyApplications } from "./data";
import type { JoinPersonal } from "./join-screen";
import { isCyrillicFullName, publicStatus } from "./logic";

/**
 * The signed-in account's part of /join (/api/join/state): role, block, e-mail, the name to
 * prefill and its applications with their public status. Nothing else — no internal status,
 * notes or other people's data.
 */
export async function loadJoinPersonal(locale: Locale): Promise<JoinPersonal> {
  const me = await getCurrentUser();
  if (!me) return { signedIn: false };
  const mine = await listMyApplications(me.id);
  const name = me.name.trim();
  return {
    signedIn: true,
    role: me.role,
    applyBlocked: me.applyBlocked,
    email: me.email,
    defaultName: isCyrillicFullName(name) ? name : "",
    applications: mine.map((a) => ({
      periodId: a.periodId,
      periodName: a.periodName ? pick(locale, a.periodName, a.periodNameEn) : "",
      status: publicStatus(a.status),
      decisionMessage: a.decisionMessage,
      createdAt: a.createdAt.toISOString(),
    })),
  };
}
