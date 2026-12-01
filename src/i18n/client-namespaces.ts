/**
 * Message namespaces sent to the browser: every namespace a client component ("use client" +
 * useTranslations) reads must be listed here (tests/messages.test.ts checks this).
 */
/** Sent with every public page (part of the cached HTML, so keep it small). */
export const baseClientNamespaces = [
  "Common",
  "Nav",
  "Theme",
  "Locale",
  "Share",
  "Gallery",
  "Errors",
] as const;
/** Added only where these client components render (forms: contact + join; Me: /me). */
const formNamespaces = ["Forms"] as const;
/** /join: the form and the account's own status (components/join/join-screen.tsx). */
export const joinNamespaces = ["Forms", "Join"] as const;
export const memberNamespaces = ["Forms", "Me", "Certificate"] as const;
/** The search page (results are drawn in the browser with the same cards as the lists). */
export const searchNamespaces = ["Search", "News", "Events", "SchoolYear"] as const;

export const clientNamespaces = [
  ...baseClientNamespaces,
  ...formNamespaces,
  ...joinNamespaces,
  ...memberNamespaces,
  ...searchNamespaces,
] as const;
