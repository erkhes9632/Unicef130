import "server-only";
import { splitLegacyName } from "@/components/me/profile-card";
import { getDb } from "@/db";
import type { Locale } from "@/i18n/routing";
import type { AppRole } from "@/lib/auth/roles";
import { getCurrentUser, getFreshUser } from "@/lib/auth/session";
import { getSiteSettings } from "@/lib/data/settings";
import { classRequiredFor } from "@/lib/users/profile";
import { currentClassList } from "@/lib/users/profile-ops";
import { findUser } from "@/lib/users/sync";
import { getMyMemberPage } from "./data";

type MemberPage = Awaited<ReturnType<typeof getMyMemberPage>>;
/** Dates travel as ISO strings (JSON). */
type Jsonified<T> = T extends Date
  ? string
  : T extends (infer U)[]
    ? Jsonified<U>[]
    : T extends object
      ? { [K in keyof T]: Jsonified<T[K]> }
      : T;

/** The signed-in person's own data for /me, /me/profile and /me/certificate (/api/me). */
export type MeState =
  | { signedIn: false }
  | {
      signedIn: true;
      role: AppRole | null;
      /** The account's display name (the greeting when there is no member record). */
      name: string;
      email: string;
      /** «Миний мэдээлэл» form values; null when the account row is missing. */
      profile: {
        initial: { lastName: string; firstName: string; className: string };
        email: string;
        classes: string[];
        classRequired: boolean;
      } | null;
      /** Members and admins only (applicants have no member area). */
      page: Jsonified<MemberPage> | null;
      activeMemberHours: number | null;
    };

/**
 * Mirrors the old per-request pages: an account without a role is checked against Clerk once
 * (a role granted a moment ago counts, like `requireMember`); only members and admins get the
 * member-area data. Never anyone else's data: everything is read for the session's own id.
 */
export async function loadMeState(locale: Locale): Promise<MeState> {
  let me = await getCurrentUser();
  if (!me) return { signedIn: false };
  if (!me.role) me = (await getFreshUser()) ?? me;
  const db = await getDb();
  const [row, classes, page, settings] = await Promise.all([
    findUser(db, me.id),
    currentClassList(db),
    me.role ? getMyMemberPage(me.id, locale) : null,
    me.role ? getSiteSettings() : null,
  ]);
  return {
    signedIn: true,
    role: me.role,
    name: me.name,
    email: me.email,
    profile: row
      ? {
          initial: { ...splitLegacyName(row), className: row.className },
          email: row.email,
          classes,
          classRequired: classRequiredFor(me.role),
        }
      : null,
    // Serialised by Response.json (dates → ISO strings).
    page: page as Jsonified<MemberPage> | null,
    activeMemberHours: settings?.membership.activeMemberHours ?? null,
  };
}
