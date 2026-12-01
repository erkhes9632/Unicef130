import type { IntlError } from "next-intl";
import { logger } from "@/lib/logger";

/**
 * A missing translation must never reach a visitor as raw "Namespace.key" text. In development,
 * tests and the production build (pre-render) it throws, so the page — and the build — fails
 * loudly. On the live site it is logged and the text stays empty.
 */
const strict = () =>
  process.env.NODE_ENV !== "production" || process.env.NEXT_PHASE === "phase-production-build";

export function onIntlError(error: IntlError) {
  if (error.code === "MISSING_MESSAGE" && strict()) throw error;
  logger.error("i18n", error.code, { message: error.originalMessage ?? error.message });
}

export function messageFallback({ key, namespace }: { key: string; namespace?: string }) {
  const full = namespace ? `${namespace}.${key}` : key;
  if (strict()) throw new Error(`Missing message: ${full}`);
  return "";
}
