import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";
import { E2E, localQuery } from "./support";

/**
 * A Server Action that never reaches the server (offline, timeout) must leave the form on the
 * page with what was typed and a clear message — never the error screen — and nothing is saved.
 * Back online, the same form saves once (double clicks while pending do nothing).
 */
test("admin form: dropped connection keeps the values, then saves once", async ({ page }) => {
  await setupClerkTestingToken({ page });
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: E2E.admin });
  await page.goto("/admin/faq");
  const question = `E2E сүлжээ ${Date.now()}`;
  const form = page.locator("form").filter({ hasText: "Нэмэх" }).last();
  await form.locator('[name="question"]').fill(question);
  await form.locator('[name="answer"]').fill("Хариулт: сүлжээ тасарсан үед ч хадгалагдана.");

  // Server Actions are POSTs to the page itself: drop them.
  await page.route("**/admin/faq", (route) =>
    route.request().method() === "POST" ? route.abort("internetdisconnected") : route.continue(),
  );
  await form.getByRole("button", { name: "Нэмэх" }).click();
  await expect(page.getByText(/Сүлжээний холболт тасарсан/).first()).toBeVisible();
  await expect(page.getByText("Алдаа гарлаа", { exact: true })).toHaveCount(0);
  await expect(form.locator('[name="question"]')).toHaveValue(question);
  expect(localQuery(`SELECT id FROM faqs WHERE question = '${question}'`)).toHaveLength(0);

  // Back online: a double click still saves exactly one row.
  await page.unroute("**/admin/faq");
  await form.getByRole("button", { name: "Нэмэх" }).dblclick();
  await expect
    .poll(() => localQuery(`SELECT id FROM faqs WHERE question = '${question}'`).length)
    .toBe(1);
  await page.waitForTimeout(1500);
  expect(localQuery(`SELECT id FROM faqs WHERE question = '${question}'`)).toHaveLength(1);
  localQuery(`DELETE FROM faqs WHERE question = '${question}' RETURNING id`);
});
