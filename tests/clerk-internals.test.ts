/**
 * Canary for the Clerk internals components/auth/skip-cache-invalidation.tsx relies on. If a
 * Clerk update changes them, the sign-in page silently goes back to Clerk's default (one extra
 * Server Action render per sign-in) — this test says so, so the skip can be adapted or removed.
 */
import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";

describe("@clerk/nextjs cache invalidation on sign-in", () => {
  test("the provider still hands clerk-js a `__internal_onBeforeSetActive` that calls the action", () => {
    const provider = readFileSync(
      "node_modules/@clerk/nextjs/dist/esm/app-router/client/ClerkProvider.js",
      "utf8",
    );
    expect(provider).toContain("window.__internal_onBeforeSetActive = ");
    expect(provider).toContain("invalidateCacheAction()");
    const action = readFileSync(
      "node_modules/@clerk/nextjs/dist/esm/app-router/server-actions.js",
      "utf8",
    );
    // Its only job: a cookie change that makes Next.js drop the client router cache.
    expect(action).toMatch(/cookies\(\)\)\.delete\(`__clerk_invalidate_cache_cookie_/);
  });

  test("the sign-in page replaces it", () => {
    expect(readFileSync("src/app/[locale]/sign-in/[[...sign-in]]/page.tsx", "utf8")).toContain(
      "<SkipCacheInvalidation />",
    );
  });
});
