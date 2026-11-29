import { getTranslations } from "next-intl/server";
import { BrandLockup } from "@/components/brand/brand-lockup";
import { Button } from "@/components/ui/button";

/** Shared 404 body. `homeLink` lets callers pass a locale-aware or plain link. */
export async function NotFoundContent({ homeLink }: { homeLink: React.ReactElement }) {
  const t = await getTranslations();
  return (
    <div className="relative isolate flex flex-1 items-center">
      <div className="container-page flex flex-col items-center py-20 text-center">
        <BrandLockup variant="mark" height={120} className="mb-6" />
        <p className="font-heading text-7xl font-bold text-link sm:text-8xl">
          {t("NotFound.code")}
        </p>
        <h1 className="mt-4 text-3xl font-bold sm:text-4xl">{t("NotFound.title")}</h1>
        <p className="mx-auto mt-3 max-w-md text-muted-foreground">{t("NotFound.description")}</p>
        <Button asChild size="lg" className="mt-8">
          {homeLink}
        </Button>
      </div>
    </div>
  );
}
