"use client";

import { useEffect } from "react";

type ClerkWindow = Window & {
  __internal_onBeforeSetActive?: (intent?: string) => Promise<void> | void;
};

/**
 * /sign-in only. Before it switches the session, clerk-js awaits
 * `window.__internal_onBeforeSetActive`, which @clerk/nextjs sets to call its Server Action
 * `invalidateCacheAction` (it deletes a dummy cookie so Next.js drops its client router cache).
 * That POST re-rendered the whole sign-in page on the Worker (63 ms CPU in production, Free
 * plan: 10 ms). Nothing here needs it: links into account areas are full page loads, the next
 * stop (/auth/continue) has never been cached, and Clerk still calls `router.refresh()` after.
 *
 * Passive effects run after the provider's layout effect, so this replaces its handler. If a
 * Clerk update renames the hook, this does nothing and Clerk's default stays (safe);
 * tests/clerk-internals.test.ts and e2e/sign-in-flow.e2e.ts notice it.
 */
export function SkipCacheInvalidation() {
  useEffect(() => {
    const w = window as ClerkWindow;
    if (typeof w.__internal_onBeforeSetActive !== "function") return;
    w.__internal_onBeforeSetActive = () => Promise.resolve();
  }, []);
  return null;
}
