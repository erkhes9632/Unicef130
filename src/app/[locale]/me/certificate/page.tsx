import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BrandLogo } from "@/components/brand/brand-logo";
import { CertificateScreen } from "@/components/me/me-screen";
import { PrintButton } from "@/components/me/print-button";
import { resolveLocale } from "@/i18n/locale";
import { getClubNames } from "@/lib/branding";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/me/certificate">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "Certificate" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * Participation certificate for the signed-in member (their own data only, from /api/me), made
 * to be printed or saved as PDF from the browser's print dialog. Cached HTML; `?year` is read in
 * the browser.
 */
export default async function CertificatePage({ params }: PageProps<"/[locale]/me/certificate">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations("Certificate");
  const names = await getClubNames(locale);
  return (
    <CertificateScreen
      clubName={names.name}
      printButton={<PrintButton label={t("print")} />}
      logo={
        // White paper in every theme and in print: always the light file.
        <BrandLogo
          variant="stacked"
          locale={locale === "en" ? "en" : "mn"}
          alt=""
          height={112}
          tone="light"
        />
      }
    />
  );
}
