import localFont from "next/font/local";

/*
 * Onest, self-hosted and pre-subset: one small variable file (weights 400–700) with Latin and
 * Mongolian Cyrillic (incl. Ө ө Ү ү, checked when the file is made). Google's own split would
 * load more files (Mongolian letters sit in its "cyrillic-ext" subset). Regenerate with
 * `bun run fonts` (scripts/fonts.ts). SIL OFL 1.1 — licence in src/assets/fonts/OFL-Onest.txt.
 */
export const fontSans = localFont({
  src: "../assets/fonts/onest.woff2",
  weight: "400 700",
  variable: "--font-body",
  display: "swap",
});
