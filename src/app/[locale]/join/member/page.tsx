import type { Metadata } from "next";
import { resolveLocale } from "@/i18n/locale";
import { JoinView, joinMetadata } from "../join-view";

/**
 * /join for signed-in visitors (the proxy rewrites them here; the address stays /join). The same
 * for every account, so it is cached like /join/guest: the browser loads the account's own data
 * from /api/join/state and shows the form, the application's status or a notice (Free plan: no
 * per-account render).
 */
export async function generateMetadata({
  params,
}: PageProps<"/[locale]/join/member">): Promise<Metadata> {
  return joinMetadata(await resolveLocale(params));
}

export default async function JoinMemberPage({ params }: PageProps<"/[locale]/join/member">) {
  return <JoinView locale={await resolveLocale(params)} signedIn deferred />;
}
