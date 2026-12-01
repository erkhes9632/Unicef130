import { expect, test } from "@playwright/test";

/**
 * Search runs in the browser over the cached index (/search-index.json): results in both
 * languages, a new search without a page load, a skeleton on slow connections and a retry when
 * the index can't be loaded.
 */
test("search: results (mn + en), a new query without a page load", async ({ page }) => {
  await page.goto("/search?q=UNICEF");
  await expect(page.locator('main a[href^="/news/"]').first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "UNICEF" })).toBeVisible();

  // The form only updates `?q` (no navigation: the marker survives).
  await page.evaluate(() => ((window as unknown as { marker: number }).marker = 1));
  await page.getByRole("searchbox").fill("zzzz-nothing");
  await page.getByRole("searchbox").press("Enter");
  await expect(page).toHaveURL(/\?q=zzzz-nothing$/);
  await expect(page.getByText("«zzzz-nothing» гэсэн үгээр юу ч олдсонгүй.")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { marker?: number }).marker)).toBe(1);

  // Back restores the previous query and its results.
  await page.goBack();
  await expect(page.getByRole("searchbox")).toHaveValue("UNICEF");
  await expect(page.locator('main a[href^="/news/"]').first()).toBeVisible();

  await page.goto("/en/search?q=UNICEF");
  await expect(page.locator('main a[href^="/en/news/"]').first()).toBeVisible();
  await page.goto("/search");
  await expect(page.getByText("Жишээ нь:")).toBeVisible();
});

test("search: skeleton while the index loads, retry after a failed load", async ({ page }) => {
  let fail = true;
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  await page.route("**/search-index.json", async (route) => {
    if (fail) return route.fulfill({ status: 503, body: "" });
    await gate;
    return route.continue();
  });
  await page.goto("/search?q=UNICEF");
  await expect(
    page.getByRole("alert").filter({ hasText: "Хайлтын мэдээлэл ачаалагдсангүй" }),
  ).toBeVisible();

  fail = false;
  await page.getByRole("button", { name: "Дахин оролдох" }).click();
  // Slow connection: placeholder cards, never an empty page.
  await expect(page.getByTestId("search-loading")).toBeVisible();
  release();
  await expect(page.getByTestId("search-loading")).toBeHidden();
  await expect(page.locator('main a[href^="/news/"]').first()).toBeVisible();
});

test("search: page and index come from the cache (no render per query)", async ({ request }) => {
  // The page: one cached HTML for every query.
  for (const path of ["/search?q=a1", "/search?q=b2", "/en/search?q=c3"]) {
    await request.get(path);
    const res = await request.get(path);
    expect([path, res.status(), res.headers()["x-opennext-cache"]]).toEqual([path, 200, "HIT"]);
  }
  // The index: built once, then the data-centre copy.
  for (const path of ["/search-index.json", "/en/search-index.json"]) {
    await request.get(path);
    const res = await request.get(path);
    expect([path, res.status(), res.headers()["x-edge-cache"]]).toEqual([path, 200, "HIT"]);
  }
  const index = await (await request.get("/search-index.json")).json();
  expect(Object.keys(index).sort()).toEqual(["about", "albums", "events", "faqs", "news"]);
  // Card fields only: no article bodies.
  expect(JSON.stringify(index)).not.toContain('"content"');
});
