import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProfileScreen } from "@/components/me/me-screen";
import { profileLabels } from "@/components/me/profile-card";
import { resolveLocale } from "@/i18n/locale";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/me/profile">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "Me.profile" });
  return { title: t("pageTitle"), robots: { index: false, follow: false } };
}

/**
 * «Миний мэдээлэл» for every signed-in person, applicants included (they have no /me yet: the
 * /join status page links here). Cached HTML; the form's values come from /api/me.
 */
export default async function MyProfilePage({ params }: PageProps<"/[locale]/me/profile">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations("Me.profile");
  return (
    <ProfileScreen
      profileLabels={{
        ...(await profileLabels(locale)),
        title: t("title"),
        intro: t("intro"),
        pageTitle: t("pageTitle"),
      }}
      back={t("back")}
    />
  );
}
