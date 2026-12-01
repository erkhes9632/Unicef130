import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";
import { E2E } from "./support";

/**
 * Signing in with an e-mail code on /sign-in: no Server Action POST back to /sign-in (Clerk's
 * cache invalidation re-rendered the page on the Worker — components/auth/
 * skip-cache-invalidation.tsx), and the account still lands where it belongs.
 */
test("sign-in with an e-mail code: back on /join, no Server Action render of /sign-in", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/sign-in/.test(new URL(r.url()).pathname))
      posts.push(`${new URL(r.url()).pathname} ${r.headers()["next-action"] ?? ""}`);
  });
  await setupClerkTestingToken({ page });
  await page.goto("/sign-in?redirect_url=%2Fjoin");
  await page.locator('input[name="identifier"]').fill(E2E.applicant);
  // The code is only accepted once Clerk has sent it (filled earlier, Clerk answers "send a
  // verification code before attempting to verify").
  // Sign-in (existing account) or sign-up (the card does both): either way the code is sent first.
  const sent = page.waitForResponse(
    (r) =>
      /\/v1\/client\/sign_(?:ins|ups)\/[^/]+\/prepare_(?:first_factor|verification)/.test(
        r.url(),
      ) && r.ok(),
    { timeout: 30_000 },
  );
  await page.locator(".cl-formButtonPrimary").click();
  await sent;
  const code = page.locator('input[autocomplete="one-time-code"]');
  await expect(code).toBeEditable();
  await code.fill("424242");
  await page.waitForURL("**/join", { timeout: 45_000 });
  // Signed in: the account's own view, not the visitor's «sign in first».
  await expect(page.getByText("Эхлээд нэвтэрнэ үү")).toHaveCount(0);
  await expect(page.getByTestId("join-loading")).toBeHidden();
  expect(posts).toEqual([]);
});
