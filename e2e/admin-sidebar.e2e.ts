import { mkdirSync } from "node:fs";
import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E } from "./support";

test.describe.configure({ mode: "serial" });

/**
 * Admin sidebar footer: icon row (theme, public site in a new tab) and the account card with
 * its menu (Бүртгэл, Сайт (Монгол), Сайт (English), Гарах) — expanded, collapsed and on a phone
 * (Sheet). Screenshots of the footer go to private/screens/sidebar-footer/ when that folder's
 * parent exists (SIDEBAR_SHOTS=0 turns them off).
 */
const SHOTS = process.env.SIDEBAR_SHOTS === "0" ? null : "private/screens/sidebar-footer";

async function adminPage(browser: Browser, width: number, theme: "light" | "dark") {
  const context = await browser.newContext({
    viewport: { width, height: width < 768 ? 812 : 900 },
    isMobile: width < 768,
    hasTouch: width < 768,
    colorScheme: theme,
  });
  const page = await context.newPage();
  await setupClerkTestingToken({ page });
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: E2E.admin });
  await page.goto("/admin");
  await page.evaluate((t) => localStorage.setItem("theme", t), theme);
  await page.reload();
  return page;
}

const footer = (page: Page) => page.locator("[data-admin-footer]:visible");

/** Avatar and text column share a vertical centre (the avatar used to sit lower). */
async function expectCentred(page: Page) {
  const card = footer(page).locator("[data-admin-user-menu]");
  const [avatar, text] = await Promise.all([
    card.locator("> span").first().boundingBox(),
    card.locator("> span").nth(1).boundingBox(),
  ]);
  expect(avatar && text).toBeTruthy();
  const mid = (b: { y: number; height: number }) => b.y + b.height / 2;
  expect(Math.abs(mid(avatar!) - mid(text!))).toBeLessThanOrEqual(2);
  expect(avatar!.width).toBe(32);
}

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await footer(page).screenshot({ path: `${SHOTS}/${name}.png` });
}

test("expanded: icon row, account card, menu by mouse and keyboard", async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await adminPage(browser, 1280, "light");
  const f = footer(page);
  await expect(f.locator("[data-admin-theme]")).toHaveAttribute("aria-label", /горим/);
  const site = f.locator("[data-admin-site]");
  await expect(site).toHaveAttribute("href", "/");
  await expect(site).toHaveAttribute("target", "_blank");
  await site.hover();
  await expect(page.getByRole("tooltip", { name: "Сайтыг шинэ цонхонд нээх" })).toBeVisible();

  const card = f.locator("[data-admin-user-menu]");
  await expect(card).toContainText("Админ");
  await expect(card).toContainText(E2E.admin);
  await expectCentred(page);
  // The e-mail is one line (cut with «…»), its full text is in the title.
  const email = card.locator(`[title="${E2E.admin}"]`);
  await expect(email).toHaveCSS("white-space", "nowrap");
  await expect(email).toHaveCSS("text-overflow", "ellipsis");

  await card.click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem", { name: "Бүртгэл" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: /Сайт \(Монгол\)/ })).toHaveAttribute(
    "href",
    "/",
  );
  await expect(menu.getByRole("menuitem", { name: /Сайт \(English\)/ })).toHaveAttribute(
    "href",
    "/en",
  );
  await expect(menu.getByRole("menuitem", { name: "Гарах" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(card).toBeFocused();

  // Keyboard only: Enter opens, arrows move, Escape closes.
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem").nth(1)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();

  // «Бүртгэл» opens Clerk's account dialog.
  await card.click();
  await page.getByRole("menuitem", { name: "Бүртгэл" }).click();
  await expect(page.locator(".cl-userProfile-root, .cl-userProfile")).toBeVisible({
    timeout: 20_000,
  });
  await page.context().close();
});

test("collapse and expand: stacked icons, avatar opens the same menu", async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await adminPage(browser, 1280, "light");
  await page.getByRole("button", { name: "Цэс хураах" }).click();
  const f = footer(page);
  const card = f.locator("[data-admin-user-menu]");
  await expect(card).not.toContainText("Админ");
  // Centred in the 76 px rail (measured once the width transition has finished).
  await expect
    .poll(async () => {
      const box = await card.boundingBox();
      const footBox = await f.boundingBox();
      return Math.abs(box!.x + box!.width / 2 - (footBox!.x + footBox!.width / 2));
    })
    .toBeLessThan(2);
  // Hovering the rail peeks it open (expanded); the keyboard keeps it collapsed.
  await f.locator("[data-admin-theme]").focus();
  await expect(page.getByRole("tooltip").first()).toBeVisible();
  await card.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Гарах" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Цэс дэлгэх" }).click();
  await expect(f.locator("[data-admin-user-menu]")).toContainText("Админ");
  await page.context().close();
});

test("screenshots: footer expanded and collapsed × light/dark × 375/1280", async ({ browser }) => {
  test.setTimeout(300_000);
  for (const theme of ["light", "dark"] as const) {
    const desk = await adminPage(browser, 1280, theme);
    await shot(desk, `1280-${theme}-expanded`);
    await footer(desk).locator("[data-admin-user-menu]").click();
    await desk.waitForTimeout(250);
    if (SHOTS)
      await desk.screenshot({
        path: `${SHOTS}/1280-${theme}-expanded-menu.png`,
        clip: { x: 0, y: 450, width: 520, height: 450 },
      });
    await desk.keyboard.press("Escape");
    await desk.getByRole("button", { name: "Цэс хураах" }).click();
    await desk.mouse.move(900, 400); // no hover peek
    await desk.waitForTimeout(400);
    await shot(desk, `1280-${theme}-collapsed`);
    await desk.getByRole("button", { name: "Цэс дэлгэх" }).click();
    await desk.context().close();

    const phone = await adminPage(browser, 375, theme);
    await phone.getByRole("button", { name: "Цэс нээх" }).click();
    await expect(footer(phone)).toBeVisible();
    await expectCentred(phone);
    await phone.waitForTimeout(300);
    await shot(phone, `375-${theme}-sheet`);
    await phone.keyboard.press("Escape");
    // Top bar: the avatar alone ("collapsed") opens the same menu.
    await phone.locator("[data-admin-user-menu]:visible").first().click();
    await expect(phone.getByRole("menuitem", { name: "Гарах" })).toBeVisible();
    if (SHOTS) await phone.screenshot({ path: `${SHOTS}/375-${theme}-topbar-menu.png` });
    await phone.context().close();
  }
});

test("«Гарах» signs out: back on the site, /admin asks to sign in", async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await adminPage(browser, 1280, "light");
  await footer(page).locator("[data-admin-user-menu]").click();
  await page.getByRole("menuitem", { name: "Гарах" }).click();
  await page.waitForURL((u) => u.pathname === "/", { timeout: 20_000 });
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/sign-in/);
  await page.context().close();
});
