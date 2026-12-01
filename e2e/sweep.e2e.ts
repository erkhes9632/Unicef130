import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E, ensureUser } from "./support";
import mn from "../messages/mn.json";

/**
 * Full sweep (opt-in: `E2E_SWEEP=1 bun run test:e2e -- e2e/sweep.e2e.ts`): every public page
 * (mn + en) as a visitor, a member and an admin, the member area and the admin panel, at
 * 375 / 768 / 1280 / 1920 px, light and dark. Fails on HTTP ≥ 400, page errors, console errors,
 * hydration warnings, horizontal overflow or layout shift > 0.1.
 * `SWEEP_SHOTS=<dir>` also saves a full-page screenshot of every page (e.g. private/screens/…).
 */
test.skip(!process.env.E2E_SWEEP, "opt-in sweep (E2E_SWEEP=1)");
test.describe.configure({ mode: "default" });
test.beforeAll(async () => {
  if (process.env.E2E_SWEEP) await ensureUser(E2E.applicant, "member", "E2E");
});

const SECTIONS = [
  "",
  "/about",
  "/impact",
  "/news",
  "/events",
  "/gallery",
  "/members",
  "/faq",
  "/support",
  "/privacy",
  "/join",
  "/search?q=UNICEF",
];
const DETAILS = [
  "/news/voleibolyn-temtseen-2026",
  "/events/voleibolyn-temtseen-2026",
  "/gallery/mod-tarikh-ajillagaa",
  "/impact/2025-2026",
  "/members/2025-2026",
];
const PUBLIC = [...SECTIONS, ...DETAILS].flatMap((p) => [p || "/", `/en${p}`]);
const MEMBER = ["/me", "/me/profile", "/me/certificate", "/en/me"];
/** Every width from the QA list (`SWEEP_WIDTHS=375,1280` narrows it). */
const ALL_WIDTHS = [320, 360, 375, 390, 412, 768, 820, 1024, 1180, 1280, 1440, 1920];
const VIEWPORTS = (process.env.SWEEP_WIDTHS?.split(",").map(Number) ?? ALL_WIDTHS).map((width) => ({
  name: String(width),
  width,
  height: width < 600 ? 812 : width < 1200 ? 1024 : 900,
  isMobile: width < 1024,
  hasTouch: width < 1024,
}));
/** A raw "Namespace.key" on screen means a translation is missing. */
const RAW_KEY = new RegExp(`\\b(?:${Object.keys(mn).join("|")})\\.[a-zA-Z]`);
const SHOTS = process.env.SWEEP_SHOTS;
const THEMES = ["light", "dark"] as const;
/** Known and harmless: the school logo is in production R2 only; Clerk dev-instance notices. */
const IGNORE =
  /Failed to load resource|Clerk has been loaded with development keys|clerk\.accounts\.dev/;

/**
 * Layout-shift counter, added once per page object: an init script added again for every
 * visited path stacked one more observer each time and multiplied the measured CLS.
 */
async function trackLayoutShift(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as {
        hadRecentInput: boolean;
        value: number;
      }[])
        if (!e.hadRecentInput) w.__cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
}

async function check(page: Page, path: string, shot?: string): Promise<string[]> {
  const issues: string[] = [];
  const onConsole = (m: { type(): string; text(): string }) => {
    const text = m.text();
    if ((m.type() === "error" || /hydrat/i.test(text)) && !IGNORE.test(text))
      issues.push(`console: ${text.slice(0, 160)}`);
  };
  const onError = (e: Error) => issues.push(`pageerror: ${String(e).slice(0, 160)}`);
  page.on("console", onConsole);
  page.on("pageerror", onError);
  try {
    const res = await page.goto(path, { waitUntil: "load" });
    if (!res || res.status() >= 400) issues.push(`status ${res?.status()}`);
    await page.waitForTimeout(600);
    const { cls, overflow, text, smallInputs, smallTargets } = await page.evaluate(() => {
      const touch = matchMedia("(pointer: coarse)").matches;
      const shown = (el: Element) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
      };
      const label = (el: Element) =>
        `${el.tagName.toLowerCase()}[${(el.getAttribute("aria-label") ?? (el as HTMLElement).innerText ?? "").trim().slice(0, 30)}]`;
      return {
        cls: (window as unknown as { __cls: number }).__cls,
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        text: document.body.innerText,
        // iOS zooms into fields under 16 px.
        smallInputs: touch
          ? [
              ...document.querySelectorAll(
                "input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), select, textarea",
              ),
            ]
              .filter((el) => shown(el) && parseFloat(getComputedStyle(el).fontSize) < 16)
              .map(label)
          : [],
        // Buttons and stand-alone links (not links inside running text) are at least 44 px.
        smallTargets: touch
          ? [...document.querySelectorAll("button, [role=button], [role=radio], [role=tab], a")]
              .filter(
                (el) =>
                  shown(el) && !el.closest("p, li p, .prose, [data-inline-links], .cl-rootBox"),
              )
              .filter((el) => {
                const r = el.getBoundingClientRect();
                // Visually hidden until focused (the skip link).
                const cs = getComputedStyle(el);
                if (r.width <= 2 || r.height <= 2 || cs.clipPath.startsWith("inset(50%"))
                  return false;
                // A stretched link (::after over the whole card) or a tap-target hit area.
                const after = getComputedStyle(el, "::after");
                if (after.content !== "none" && after.position === "absolute") {
                  const w = parseFloat(after.width);
                  const h = parseFloat(after.height);
                  if (Number.isNaN(w) || Math.min(w, h) >= 43.5) return false;
                }
                return Math.min(r.width, r.height) < 43.5;
              })
              .map(label)
          : [],
      };
    });
    if (cls > 0.05) issues.push(`CLS ${cls.toFixed(3)}`);
    if (overflow) issues.push("horizontal overflow");
    const raw = text.split("\n").filter((line) => RAW_KEY.test(line));
    if (raw.length) issues.push(`raw translation keys: ${raw.join(" | ").slice(0, 160)}`);
    if (smallInputs.length) issues.push(`inputs under 16px: ${smallInputs.join(", ")}`);
    if (smallTargets.length)
      issues.push(`touch targets under 44px: ${[...new Set(smallTargets)].slice(0, 8).join(", ")}`);
    if (shot) await page.screenshot({ path: shot, fullPage: true });
  } finally {
    page.off("console", onConsole);
    page.off("pageerror", onError);
  }
  return issues;
}

async function sweep(browser: Browser, who: string, email: string | null, paths: string[]) {
  const problems: string[] = [];
  for (const vp of VIEWPORTS)
    for (const theme of THEMES) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
        hasTouch: vp.hasTouch,
        colorScheme: theme,
        locale: "mn-MN",
      });
      const page = await context.newPage();
      await trackLayoutShift(page);
      if (email) {
        await setupClerkTestingToken({ page });
        await page.goto("/sign-in");
        await clerk.signIn({ page, emailAddress: email });
      }
      for (const path of paths) {
        const name = `${who}-${vp.name}-${theme}-${path.replace(/^\//, "").replace(/[/?=]/g, "_") || "home"}.png`;
        for (const issue of await check(page, path, SHOTS ? `${SHOTS}/${name}` : undefined))
          problems.push(`${who} ${vp.name} ${theme} ${path}: ${issue}`);
      }
      await context.close();
    }
  return problems;
}

test("visitor: every public page", async ({ browser }) => {
  test.setTimeout(2_400_000);
  expect(await sweep(browser, "visitor", null, PUBLIC)).toEqual([]);
});

test("member: public pages + member area", async ({ browser }) => {
  test.setTimeout(2_400_000);
  expect(await sweep(browser, "member", E2E.applicant, [...PUBLIC, ...MEMBER])).toEqual([]);
});

test("admin: public pages + every admin page", async ({ browser }) => {
  test.setTimeout(3_000_000);
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await setupClerkTestingToken({ page });
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: E2E.admin });
  await page.goto("/admin");
  const admin = await page
    .locator('nav a[href^="/admin"]')
    .evaluateAll((as) => [
      ...new Set(as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!)),
    ]);
  await ctx.close();
  expect(await sweep(browser, "admin", E2E.admin, [...PUBLIC, ...admin])).toEqual([]);
});
