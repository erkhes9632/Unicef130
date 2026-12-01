import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test, type Page } from "@playwright/test";
import { E2E, findUser, localQuery } from "./support";

test.describe.configure({ mode: "serial" });

/** Programmatic sign-in needs clerk-js on the page: public pages don't load it, /sign-in does. */
async function signInAs(page: Page, email: string) {
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: email });
}

test("applicant: signs up with an e-mail code, applies once, sees the status", async ({ page }) => {
  await setupClerkTestingToken({ page });
  await page.goto("/join");
  await expect(page.getByText("Эхлээд нэвтэрнэ үү")).toBeVisible();
  await page.getByRole("link", { name: "Нэвтэрч өргөдөл гаргах" }).click();

  await page.locator('input[name="identifier"]').fill(E2E.applicant);
  // The code is accepted only once Clerk has sent it (sign-in or, for a new account, sign-up).
  const sent = page.waitForResponse(
    (r) =>
      /\/v1\/client\/sign_(?:ins|ups)\/[^/]+\/prepare_(?:first_factor|verification)/.test(
        r.url(),
      ) && r.ok(),
    { timeout: 30_000 },
  );
  await page.locator(".cl-formButtonPrimary").click();
  await sent;
  // Deterministic code entry: the six boxes are drawn over ONE real input. Keys typed before it
  // had focus were lost (the old flake); filling the input itself does not depend on focus.
  const code = page.locator('input[autocomplete="one-time-code"]');
  await expect(code).toBeEditable();
  await code.fill("424242");
  await page.waitForURL("**/join", { timeout: 45_000 });

  await expect(page.getByText(E2E.applicant)).toBeVisible();
  // Validation in the browser: an empty form lists what to fix and sends nothing.
  await page.getByRole("button", { name: "Илгээх" }).click();
  await expect(page.getByText("Илгээхийн өмнө дараах талбаруудыг шалгана уу:")).toBeVisible();
  await page.locator("#join-phone").fill("1234");
  await page.locator("#join-phone").blur();
  await expect(page.locator("#join-phone")).toHaveAttribute("aria-invalid", "true");
  await page.locator("#join-fullName").fill("Батын Анужин");
  await page.locator("#join-className").selectOption("10А");
  await page.locator("#join-phone").fill("8811 2233");
  await page
    .locator("#join-reason")
    .fill("Хүүхдийн эрхийн талаар илүү ихийг мэдэж, бусдад туслахыг хүсэж байна.");
  await page.locator("main fieldset button[role=checkbox]").first().click();
  await page.locator("main form > div button[role=checkbox]").last().click();
  // A double click sends one application (button disabled while sending; one per account).
  await page.getByRole("button", { name: "Илгээх" }).dblclick();

  await expect(page.getByRole("heading", { name: "Хүлээгдэж байна" })).toBeVisible();
  expect(
    localQuery(
      "SELECT id FROM applications WHERE email = 'e2e-applicant+clerk_test@example.com' AND period_id = 'e2e-period'",
    ),
  ).toHaveLength(1);
  await page.reload();
  await expect(page.locator("#join-fullName")).toHaveCount(0);
});

test("applicant: /admin explains there are no admin rights; /me → /join; no admin link", async ({
  page,
}) => {
  await setupClerkTestingToken({ page });
  await signInAs(page, E2E.applicant);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Танд админ эрх байхгүй" })).toBeVisible();
  await expect(page.getByText(E2E.applicant)).toBeVisible();
  await expect(page.getByRole("link", { name: "Гараад дахин нэвтрэх" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Админ цэс" })).toHaveCount(0);
  await page.goto("/me");
  await expect(page).toHaveURL(/\/join$/);
  await page.goto("/");
  await expect(page.locator('header a[href="/admin"]')).toHaveCount(0);
});

test("admin: lands on /admin after sign-in and sees the «Админ» button on public pages", async ({
  page,
}) => {
  await setupClerkTestingToken({ page });
  await signInAs(page, E2E.admin);
  // The post-sign-in landing route (Clerk's fallback redirect) sends admins to the panel.
  await page.goto("/auth/continue");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("navigation", { name: "Админ цэс" })).toBeVisible();
  await page.goto("/about");
  const adminButton = page.locator("header").getByRole("link", { name: "Админ", exact: true });
  await expect(adminButton).toBeVisible();
  await page.getByRole("button", { name: "Бүртгэлийн цэс" }).click();
  await expect(page.getByRole("menuitem", { name: "Админ хэсэг" })).toBeVisible();
  await page.keyboard.press("Escape");
  await adminButton.click();
  await expect(page).toHaveURL(/\/admin$/);
  // Mobile: the menu sheet has the same shortcut.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/about");
  await page.getByRole("button", { name: "Цэс нээх" }).click();
  await expect(page.getByRole("dialog").getByRole("link", { name: "Админ хэсэг" })).toBeVisible();
});

test("admin approves → the applicant becomes a member", async ({ page }) => {
  await setupClerkTestingToken({ page });
  await signInAs(page, E2E.admin);
  await page.goto("/admin/applications?q=Анужин");
  const row = page.locator("details").filter({ hasText: "Батын Анужин" }).first();
  await row.locator("summary").click();
  await row.getByLabel("Төлөв").selectOption("accepted");
  await expect(page.getByText(/Тэнцсэн гэж тэмдэглэлээ/)).toBeVisible();
  await expect
    .poll(async () => (await findUser(E2E.applicant))?.publicMetadata.role)
    .toBe("member");
  // D1 follows Clerk, and the new member is in the current school year (hidden by default).
  const clerkId = (await findUser(E2E.applicant))!.id;
  expect(localQuery(`SELECT role FROM users WHERE id = '${clerkId}'`)).toEqual([
    { role: "member" },
  ]);
  const year = localQuery<{ value: string }>(
    "SELECT value FROM settings WHERE key = 'schoolYear'",
  )[0]?.value;
  const current = year ? (JSON.parse(year) as { current?: string }).current : undefined;
  expect(
    localQuery(
      `SELECT y.school_year, y.show_publicly FROM member_years y JOIN members m ON m.id = y.member_id WHERE m.user_id = '${clerkId}'`,
    ),
  ).toContainEqual({ school_year: current || "2026-2027", show_publicly: 0 });
});

test("member: /join links to /me, which shows the member area", async ({ page }) => {
  await setupClerkTestingToken({ page });
  await signInAs(page, E2E.applicant);
  await page.goto("/join");
  await page.getByRole("button", { name: "Миний хэсэг рүү" }).click();
  await page.waitForURL("**/me");
  await expect(page.getByRole("heading", { name: "Сайн дурын цаг" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Миний мэдээлэл" })).toBeVisible();
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Танд админ эрх байхгүй" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Миний хэсэг" })).toBeVisible();
  await page.goto("/auth/continue");
  await expect(page).toHaveURL(/\/me$/);
});

test("admin can't delete their own account from /me", async ({ page }) => {
  await setupClerkTestingToken({ page });
  await signInAs(page, E2E.admin);
  await page.goto("/me");
  await expect(page.getByText(/Админ өөрийн бүртгэлийг устгах боломжгүй/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Бүртгэлээ устгах" })).toHaveCount(0);
  await page.goto("/admin/users?q=e2e-admin%2Bclerk");
  await expect(page.getByText("Өөрийн бүртгэлийн эрхийг өөр админ өөрчилнө.")).toBeVisible();
});

test("admin bans and unbans an account from Админ → Хэрэглэгчид (Clerk follows)", async ({
  page,
}) => {
  await setupClerkTestingToken({ page });
  await signInAs(page, E2E.admin);
  await page.goto("/admin/users?q=e2e-applicant%2Bclerk");
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Идэвхгүй болгох" }).first().click();
  await expect.poll(async () => (await findUser(E2E.applicant))?.banned).toBe(true);
  await expect(page.getByRole("button", { name: "Идэвхжүүлэх" }).first()).toBeVisible();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Идэвхжүүлэх" }).first().click();
  await expect.poll(async () => (await findUser(E2E.applicant))?.banned).toBe(false);
});
