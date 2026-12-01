import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";
import { E2E } from "./support";

/**
 * The member area (/me, /me/profile, /me/certificate) is cached HTML, the same for everyone;
 * the person's own data comes from /api/me: nothing personal in the copy, placeholders while
 * loading, a retry when it can't be loaded.
 */
test("member area: cached pages without personal data, the person's data from /api/me", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await setupClerkTestingToken({ page });
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: E2E.admin });
  const cookie = (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join("; ");

  for (const path of ["/me", "/me/profile", "/en/me/certificate?year=2025-2026"]) {
    // A first visit renders it (ISR; a stale page is refreshed in the background), a fresh
    // answer stores the copy, later ones are served from it. Never anything personal.
    await expect(async () => {
      const res = await page.request.get(path, { headers: { cookie } });
      expect([path, res.status()]).toEqual([path, 200]);
      expect(await res.text()).not.toContain(E2E.admin);
      expect([path, res.headers()["x-edge-cache"]]).toEqual([path, "HIT"]);
    }).toPass({ timeout: 20_000, intervals: [300, 500, 1000] });
  }
  // Without a session: still the sign-in redirect, never the cached page.
  const anon = await page.request.get("/me", { headers: { cookie: "" }, maxRedirects: 0 });
  expect(anon.status()).toBe(307);
  expect(anon.headers().location).toContain("/sign-in");
  expect(await (await page.request.get("/api/me", { headers: { cookie: "" } })).json()).toEqual({
    signedIn: false,
  });
  const api = await page.request.get("/api/me?locale=mn", { headers: { cookie } });
  expect(api.headers()["cache-control"]).toContain("no-store");
  expect(await api.json()).toMatchObject({ signedIn: true, role: "admin", email: E2E.admin });

  await page.goto("/me");
  await expect(page.getByText(E2E.admin).first()).toBeVisible();
  await expect(
    page.getByText("Админ өөрийн бүртгэлийг устгах боломжгүй", { exact: false }),
  ).toBeVisible();
  await page.goto("/me/certificate");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("member area: placeholders while loading, retry after a failed load", async ({ page }) => {
  test.setTimeout(120_000);
  await setupClerkTestingToken({ page });
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: E2E.admin });
  let fail = true;
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  await page.route("**/api/me**", async (route) => {
    if (fail) return route.fulfill({ status: 503, body: "" });
    await gate;
    return route.continue();
  });
  await page.goto("/me");
  await expect(
    page.getByRole("alert").filter({ hasText: "Таны мэдээллийг ачаалж чадсангүй" }),
  ).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: "Дахин оролдох" }).click();
  await expect(page.getByTestId("me-loading")).toBeVisible();
  release();
  await expect(page.getByTestId("me-loading")).toBeHidden();
  await expect(page.getByText(E2E.admin).first()).toBeVisible();
});
