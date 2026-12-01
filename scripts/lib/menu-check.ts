import { chromium } from "@playwright/test";
import mn from "../../messages/mn.json";

/**
 * Browser part of `bun run smoke` (signed out, 375 px phone, GET only): a few key pages and the
 * phone menu in mn and en must show no raw "Namespace.key" text (a missing translation), the
 * menu's sign-in button must read «Нэвтрэх» / «Sign in», and the three theme pills must sit on
 * one row. The 2026-12 bug: the menu showed "Auth.signIn" because the namespace never reached
 * the browser.
 */
const RAW_KEY = new RegExp(`\\b(?:${Object.keys(mn).join("|")})\\.[a-zA-Z]`);
const PAGES = [
  { path: "/", signIn: "Нэвтрэх" },
  { path: "/news", signIn: "Нэвтрэх" },
  { path: "/en", signIn: "Sign in" },
  { path: "/en/about", signIn: "Sign in" },
];

export async function checkMobileMenu(
  base: string,
  headers: Record<string, string> = {},
): Promise<string[]> {
  const failures: string[] = [];
  const origin = new URL(base).origin;
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (const { path, signIn } of PAGES) {
      const context = await browser.newContext({
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      });
      if (Object.keys(headers).length)
        await context.route(
          (url) => url.origin === origin,
          (route) => route.continue({ headers: { ...route.request().headers(), ...headers } }),
        );
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(String(e).slice(0, 160)));
      try {
        await page.goto(base + path, { waitUntil: "load" });
        const rawOnPage = (await page.locator("body").innerText())
          .split("\n")
          .filter((l) => RAW_KEY.test(l));
        if (rawOnPage.length) failures.push(`${path}: raw keys on the page — ${rawOnPage[0]}`);
        await page.getByRole("button", { name: /Цэс нээх|Open menu/ }).click();
        const menu = page.getByRole("dialog");
        await menu.waitFor({ state: "visible", timeout: 10_000 });
        await page.waitForTimeout(500);
        const rawInMenu = (await menu.innerText()).split("\n").filter((l) => RAW_KEY.test(l));
        if (rawInMenu.length) failures.push(`${path} menu: raw keys — ${rawInMenu.join(", ")}`);
        if (!(await menu.getByRole("link", { name: signIn, exact: true }).count()))
          failures.push(`${path} menu: no «${signIn}» button`);
        const tops = await menu
          .getByRole("radio")
          .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
        if (tops.length !== 3 || new Set(tops).size !== 1)
          failures.push(`${path} menu: theme choices not three on one row (${tops.join(",")})`);
        await page.keyboard.press("Escape");
        if (errors.length) failures.push(`${path}: page error — ${errors[0]}`);
      } catch (err) {
        failures.push(`${path}: ${String(err).split("\n")[0]}`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  return failures;
}
