/** `bun run release`: parsing wrangler output and the order of the steps. */
import { describe, expect, test } from "bun:test";
import {
  countPrerendered,
  parseLiveVersion,
  parseUploadedVersion,
  releaseSteps,
} from "../scripts/lib/release-plan";
import { FailureStreaks, failureReason, pauseAfter, routeGroup } from "../scripts/lib/warm-plan";

const LIVE = "1e8906a3-7141-42d1-870c-14f67b8deeb0";
const NEXT = "45158f74-f703-461a-baa2-6f6d565e6dd8";

describe("release", () => {
  test("reads the uploaded version id", () => {
    expect(
      parseUploadedVersion(`Uploaded unicef-club-130 (28.52 sec)\nWorker Version ID: ${NEXT}\n`),
    ).toBe(NEXT);
    expect(parseUploadedVersion("✘ [ERROR] upload failed")).toBeNull();
  });
  test("reads the live version only when exactly one version has 100 %", () => {
    expect(
      parseLiveVersion(JSON.stringify({ versions: [{ version_id: LIVE, percentage: 100 }] })),
    ).toBe(LIVE);
    expect(
      parseLiveVersion(
        JSON.stringify({
          versions: [
            { version_id: LIVE, percentage: 90 },
            { version_id: NEXT, percentage: 10 },
          ],
        }),
      ),
    ).toBeNull();
    expect(parseLiveVersion("not json")).toBeNull();
  });
  test("the new version is pinned at 0 % first; abort and rollback return the live one", () => {
    const s = releaseSteps(LIVE, NEXT);
    expect(s.pin).toContain(`${LIVE}@100%`);
    expect(s.pin).toContain(`${NEXT}@0%`);
    expect(s.warm).toEqual(["bun", "scripts/warm-cache.ts", "--version", NEXT]);
    expect(s.check).toEqual(["bun", "scripts/smoke.ts", "--version", NEXT]);
    expect(s.unpin).toContain(`${LIVE}@100%`);
    expect(s.unpin.join(" ")).not.toContain(`${NEXT}@`);
    expect(s.promote).toContain(`${NEXT}@100%`);
    expect(s.rollback).toBe(`bunx wrangler versions deploy ${LIVE}@100% --yes`);
  });
  test("pre-rendered pages are counted from the OpenNext cache files", () => {
    const files = [
      ".open-next/cache/BID/route-cache/APP_PAGE/abc/$/mn.cache",
      ".open-next/cache/BID/route-cache/APP_PAGE/abc/$/en/about.cache",
      ".open-next/cache/BID/route-cache/APP_PAGE/abc/$/mn/news/mod-tarikh.cache",
      ".open-next/cache/BID/route-cache/APP_PAGE/abc/$/en/news/mod-tarikh.cache",
      ".open-next/cache/BID/route-cache/APP_PAGE/abc/$/mn/events/mod-tarikh.cache",
      ".open-next/cache/BID/route-cache/APP_PAGE/abc/$/_not-found.cache",
      ".open-next/cache/BID/route-cache/APP_ROUTE/def/$/manifest.webmanifest.cache",
    ];
    expect(countPrerendered(files)).toEqual({ pages: 5, news: 2, events: 1 });
  });
});

describe("cache:warm", () => {
  test("a detail page stands for its section, in both languages", () => {
    expect(routeGroup("/news/a")).toBe("/news/*");
    expect(routeGroup("/en/news/b")).toBe("/news/*");
    expect(routeGroup("/events/x")).toBe("/events/*");
    expect(routeGroup("/news")).toBe("/news");
    expect(routeGroup("/en")).toBe("/");
    expect(routeGroup("/")).toBe("/");
  });
  test("two failures of the same kind in a row stop the warm-up; a success resets", () => {
    const s = new FailureStreaks(2);
    expect(s.record("/news/a", false)).toBeNull();
    expect(s.record("/events/a", false)).toBeNull();
    expect(s.record("/news/b", false)).toEqual({ group: "/news/*", paths: ["/news/a", "/news/b"] });
    const t = new FailureStreaks(2);
    expect(t.record("/news/a", false)).toBeNull();
    expect(t.record("/news/b", true)).toBeNull();
    expect(t.record("/en/news/c", false)).toBeNull();
  });
  test("no pause after a cache hit, a pause after a render", () => {
    expect(pauseAfter("HIT", 5000)).toBe(0);
    expect(pauseAfter(null, 5000)).toBe(5000);
    expect(pauseAfter("MISS", 5000)).toBe(5000);
  });
  test("a CPU stop is explained", () => {
    expect(failureReason(503, "")).toContain("CPU");
    expect(failureReason(500, "<p>Error code 1102</p>")).toContain("CPU");
    expect(failureReason(0, "")).toContain("no answer");
  });
});
