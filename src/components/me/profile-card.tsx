import { getTranslations } from "next-intl/server";
import type { ProfileFormLabels } from "./profile-form";

/** Labels of the profile form in the page language (also used by the admin dialog, in mn). */
export async function profileLabels(locale: "mn" | "en"): Promise<ProfileFormLabels> {
  const t = await getTranslations({ locale, namespace: "Me.profile" });
  return {
    lastName: t("lastName"),
    firstName: t("firstName"),
    className: t("className"),
    classHint: t("classHint"),
    classOptional: t("classOptional"),
    email: t("email"),
    emailNote: t("emailNote"),
    save: t("save"),
    saved: t("saved"),
    chooseClass: t("chooseClass"),
    errors: Object.fromEntries(
      (
        [
          "required",
          "tooLong",
          "nameChars",
          "className",
          "rate",
          "unauthenticated",
          "forbidden",
          "notFound",
          "server",
        ] as const
      ).map((k) => [k, t(`errors.${k}`)]),
    ),
  };
}

/**
 * Rows from before first/last names were stored separately: the old display name was
 * "Нэр Овог" (Clerk order), so the first word is the first name.
 */
export function splitLegacyName(row: { name: string; firstName: string; lastName: string }) {
  if (row.firstName || row.lastName) return { firstName: row.firstName, lastName: row.lastName };
  const [first = "", ...rest] = row.name.trim().split(/\s+/);
  return { firstName: first, lastName: rest.join(" ") };
}
