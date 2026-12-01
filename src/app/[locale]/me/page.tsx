import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BrandLockup } from "@/components/brand/brand-lockup";
import { MeScreen } from "@/components/me/me-screen";
import { profileLabels } from "@/components/me/profile-card";
import { resolveLocale } from "@/i18n/locale";

export async function generateMetadata({ params }: PageProps<"/[locale]/me">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "Me" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * Member area. The same cached HTML for everyone (Free plan: no per-person render): the proxy
 * sends visitors without a session to sign in, and the page draws the person's own data from
 * /api/me in the browser (components/me/me-screen.tsx; applicants are sent on to /join).
 */
export default async function MePage({ params }: PageProps<"/[locale]/me">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations("Me");
  const tp = await getTranslations("Me.profile");
  return (
    <MeScreen
      profileLabels={{
        ...(await profileLabels(locale)),
        title: tp("title"),
        intro: tp("intro"),
        pageTitle: tp("pageTitle"),
      }}
      noMemberRecord={
        <section className="flex flex-col items-center gap-4 rounded-3xl bg-sky p-6 text-center text-on-accent">
          <BrandLockup variant="stacked" height={140} />
          <p className="text-sm text-muted-foreground">{t("noMemberRecord")}</p>
        </section>
      }
    />
  );
}
