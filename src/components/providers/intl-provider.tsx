"use client";

import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { messageFallback, onIntlError } from "@/i18n/missing-message";
import type { Locale } from "@/i18n/routing";

/**
 * Client message provider with the shared missing-message handling (a function can't be passed
 * from a server component, so the handlers are attached here).
 */
export function IntlProvider({
  locale,
  messages,
  children,
}: {
  locale: Locale;
  messages: AbstractIntlMessages;
  children: React.ReactNode;
}) {
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={messages}
      timeZone="Asia/Ulaanbaatar"
      onError={onIntlError}
      getMessageFallback={messageFallback}
    >
      {children}
    </NextIntlClientProvider>
  );
}
