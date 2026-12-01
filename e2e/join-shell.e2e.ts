import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";
import { E2E } from "./support";

/**
 * Signed-in /join is a cached page (the same HTML for every account, data-centre copy) and the
 * account's own data comes from /api/join/state: nothing personal in the copy, placeholders
 * while the data loads, a retry when it can't be loaded.
 */
test("signed-in /join: cached page without personal data, the account's view from the API", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await setupClerkTestingToken({ page });
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: E2E.admin });

  const cookie = (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
  // The page: the data-centre copy once it is stored (a stale page is refreshed in the
  // background first); never the e-mail, always the proxy's CSP that lets Clerk load.
  await expect(async () => {
    const res = await page.request.get("/join", { headers: { cookie } });
    expect(res.status()).toBe(200);
    expect(await res.text()).not.toContain(E2E.admin);
    expect(res.headers()["content-security-policy"]).toContain("clerk");
    expect(res.headers()["x-edge-cache"]).toBe("HIT");
  }).toPass({ timeout: 20_000, intervals: [300, 500, 1000] });

  // The API answers only for the session (no cache), and only with this account's data.
  const api = await page.request.get("/api/join/state?locale=mn", { headers: { cookie } });
  expect(api.headers()["cache-control"]).toContain("no-store");
  const state = await api.json();
  expect(state).toMatchObject({ signedIn: true, role: "admin" });
  const anon = await page.request.get("/api/join/state", { headers: { cookie: "" } });
  expect(await anon.json()).toEqual({ signedIn: false });

  await page.goto("/join");
  await expect(page.getByRole("heading", { name: "Та админ эрхтэй байна" })).toBeVisible();
});

test("signed-in /join: placeholders while loading, retry after a failed load", async ({ page }) => {
  test.setTimeout(120_000);
  await setupClerkTestingToken({ page });
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: E2E.admin });

  let fail = true;
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  await page.route("**/api/join/state**", async (route) => {
    if (fail) return route.fulfill({ status: 503, body: "" });
    await gate;
    return route.continue();
  });
  await page.goto("/join");
  await expect(
    page.getByRole("alert").filter({ hasText: "Таны өргөдлийн мэдээллийг ачаалж чадсангүй" }),
  ).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: "Дахин оролдох" }).click();
  await expect(page.getByTestId("join-loading")).toBeVisible();
  release();
  await expect(page.getByTestId("join-loading")).toBeHidden();
  await expect(page.getByRole("heading", { name: "Та админ эрхтэй байна" })).toBeVisible();
});
