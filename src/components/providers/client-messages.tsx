import type { AbstractIntlMessages } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { baseClientNamespaces } from "@/i18n/client-namespaces";
import type { Locale } from "@/i18n/routing";
import { IntlProvider } from "./intl-provider";

/**
 * Adds message namespaces for the client components below it (a nested provider replaces the
 * messages, so the base namespaces are included again). Keeps big namespaces like "Forms" out of
 * every cached page.
 */
export async function ClientMessages({
  namespaces,
  children,
}: {
  namespaces: readonly string[];
  children: React.ReactNode;
}) {
  const [all, locale] = await Promise.all([getMessages(), getLocale()]);
  const messages = all as unknown as Record<string, AbstractIntlMessages>;
  const pick = [...baseClientNamespaces, ...namespaces].filter((ns) => ns in messages);
  return (
    <IntlProvider
      locale={locale as Locale}
      messages={Object.fromEntries(pick.map((ns) => [ns, messages[ns]!]))}
    >
      {children}
    </IntlProvider>
  );
}
