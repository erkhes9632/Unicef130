import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test, type Page } from "@playwright/test";
import { E2E } from "./support";
import mn from "../messages/mn.json";

/**
 * Phone menu (Sheet): translated labels (never a raw "Namespace.key"), no repeated group/link
 * names, one button style, theme pills on one row at 360 px, scroll lock, Escape / outside
 * click, focus trap and focus return, the current page highlighted, and the signed-in card.
 */
const RAW_KEY = new RegExp(`\\b(?:${Object.keys(mn).join("|")})\\.[a-zA-Z]`);

export async function visibleRawKeys(page: Page) {
  const text = await page.locator("body").innerText();
  return text.split("\n").filter((line) => RAW_KEY.test(line));
}

async function openMenu(page: Page) {
  const button = page.getByRole("button", { name: /Цэс нээх|Open menu/ });
  await button.click();
  const menu = page.getByTestId("mobile-menu");
  await expect(menu).toBeVisible();
  // The slide-in has finished (no transform left).
  await expect
    .poll(() => menu.evaluate((el) => getComputedStyle(el).transform))
    .toMatch(/none|matrix\(1, 0, 0, 1, 0, 0\)/);
  return { button, menu };
}

for (const width of [320, 360, 375, 412]) {
  test(`phone menu at ${width}px (mn + en)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 760 });
    for (const [path, signIn, about, aboutGroup] of [
      ["/about", "Нэвтрэх", "Клубын тухай", "Бидний тухай"],
      ["/en/about", "Sign in", "About the club", "About us"],
    ] as const) {
      await page.goto(path);
      const { button, menu } = await openMenu(page);
      expect(await visibleRawKeys(page)).toEqual([]);
      await expect(menu.getByRole("link", { name: signIn })).toBeVisible();

      // Group caption and its first link have different names; the current page is marked.
      await expect(menu.getByText(aboutGroup, { exact: true })).toHaveCount(1);
      const current = menu.locator('a[aria-current="page"]');
      await expect(current).toHaveText(about);

      // Search and language: the same border width and height.
      const search = menu.getByRole("link", { name: /Хайх|Search/ });
      const lang = menu.getByRole("button", { name: /English|Монгол/ });
      const style = (l: typeof search) =>
        l.evaluate((el) => {
          const s = getComputedStyle(el);
          return [s.borderTopWidth, s.borderTopColor, s.height, s.outlineStyle].join(" ");
        });
      expect(await style(search)).toBe(await style(lang));

      // Theme: three equal pills on one row, the chosen one filled.
      const radios = menu.getByRole("radio");
      await expect(radios).toHaveCount(3);
      const boxes = await radios.evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return {
            top: Math.round(r.top),
            width: Math.round(r.width),
            clipped: el.scrollWidth > el.clientWidth,
          };
        }),
      );
      expect(new Set(boxes.map((b) => b.top)).size).toBe(1);
      expect(
        Math.max(...boxes.map((b) => b.width)) - Math.min(...boxes.map((b) => b.width)),
      ).toBeLessThanOrEqual(1);
      await radios.nth(1).click();
      await expect(radios.nth(1)).toHaveAttribute("aria-checked", "true");
      await expect(page.locator("html")).toHaveClass(/dark/);
      await expect
        .poll(() => radios.nth(1).evaluate((el) => getComputedStyle(el).backgroundColor))
        .not.toMatch(/rgba\(0, 0, 0, 0\)|transparent/);

      // Nothing overflows the panel.
      expect(await menu.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);

      // Scroll lock: the page behind keeps its position while the menu is open.
      const before = await page.evaluate(() => window.scrollY);
      await page.mouse.wheel(0, 600);
      await page.waitForTimeout(200);
      expect(await page.evaluate(() => window.scrollY)).toBe(before);

      // Focus stays inside; Escape closes and focus returns to the menu button.
      for (let i = 0; i < 30; i++) await page.keyboard.press("Tab");
      expect(await menu.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
      await expect(button).toBeFocused();

      // Outside click closes too.
      await openMenu(page);
      await page.mouse.click(5, 400);
      await expect(menu).toBeHidden();
      await page.evaluate(() => localStorage.removeItem("theme"));
    }
  });
}

test("phone menu, signed in as admin: account card, «Миний хэсэг», «Админ хэсэг»", async ({
  page,
}) => {
  test.skip(!process.env.CLERK_FAPI, "needs the Clerk testing setup (full e2e run)");
  await page.setViewportSize({ width: 375, height: 812 });
  await setupClerkTestingToken({ page });
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: E2E.admin });
  // The display hint is set by /auth/continue.
  await page.goto("/auth/continue?locale=mn");
  await page.goto("/news");
  const { menu } = await openMenu(page);
  expect(await visibleRawKeys(page)).toEqual([]);
  await expect(menu.getByText("Нэвтэрсэн")).toBeVisible();
  await expect(menu.getByRole("link", { name: "Миний хэсэг" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Админ хэсэг" })).toHaveAttribute("href", "/admin");
  await expect(menu.getByRole("link", { name: "Гарах" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Нэвтрэх" })).toHaveCount(0);
});
