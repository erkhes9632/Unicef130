import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import sharp from "sharp";
import { E2E, localQuery, localSql } from "./support";

test.describe.configure({ mode: "serial" });

/**
 * «Админ өөрчлөлт → нийтийн сайт»: every kind of admin edit reaches the CACHED public pages
 * (mn + en) within seconds — stale mark, then the background re-render started by the action
 * itself (lib/admin/revalidate.ts). Run against the local Worker (`bun run preview`, ideally a
 * pre-rendered build: `PRERENDER_PUBLIC=local bun run cf:build`). Each check prints how many
 * seconds the change took to show. Leaves no test data behind.
 */
const STAMP = Date.now().toString(36);
/** Upper bound for a change to show on a cached page (local Worker). */
const MAX_SECONDS = 20;
const timings: string[] = [];

test.afterAll(() => {
  localSql(
    [
      `DELETE FROM slug_redirects WHERE from_slug LIKE 'e2e-pr-%'`,
      `DELETE FROM news WHERE slug LIKE 'e2e-pr-%'`,
      `DELETE FROM images WHERE album_id IN (SELECT id FROM albums WHERE slug LIKE 'e2e-pr-%')`,
      `DELETE FROM albums WHERE slug LIKE 'e2e-pr-%'`,
      `DELETE FROM faqs WHERE question LIKE 'E2E асуулт %'`,
      `DELETE FROM member_years WHERE member_id IN (SELECT id FROM members WHERE name LIKE 'E2E Удирдагч %')`,
      `DELETE FROM members WHERE name LIKE 'E2E Удирдагч %'`,
    ].join("; "),
  );
  console.log(`\nAdmin edit → public page (seconds):\n  ${timings.join("\n  ")}`);
});

async function signInAsAdmin(page: Page) {
  await setupClerkTestingToken({ page });
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: E2E.admin });
}

/** Polls the public page until `check` passes; records and bounds the time it took. */
async function showsWithin(label: string, check: () => Promise<void>) {
  const t0 = Date.now();
  await expect(check).toPass({ timeout: MAX_SECONDS * 1000, intervals: [500, 1000] });
  const s = (Date.now() - t0) / 1000;
  timings.push(`${label}: ${s.toFixed(1)}`);
}

const html = async (request: APIRequestContext, path: string) => {
  const res = await request.get(path);
  expect(res.status(), path).toBe(200);
  return res.text();
};
const contains = (request: APIRequestContext, path: string, text: string) => async () =>
  expect(await html(request, path)).toContain(text);
const lacks = (request: APIRequestContext, path: string, text: string) => async () => {
  const res = await request.get(path);
  if (res.status() === 404) return;
  expect(await res.text()).not.toContain(text);
};

test("news: publish → home, list, page (mn + en); draft → gone", async ({ page, request }) => {
  test.setTimeout(300_000);
  const title = `E2E шинэ мэдээ ${STAMP}`;
  const slug = `e2e-pr-news-${STAMP}`;
  await signInAsAdmin(page);
  await page.goto("/admin/news/new");
  await page.locator("#title").fill(title);
  await page.locator("#slug").fill(slug);
  await page.locator("#excerpt").fill("E2E туршилт.");
  await page.locator(".ProseMirror").first().click();
  await page.keyboard.type("E2E агуулга.");
  await page.locator("#status").selectOption("published");
  await page.getByRole("button", { name: "Хадгалах" }).first().click();
  await page.waitForURL(/\/admin\/news\/[^/]+\?saved=1/);
  const editUrl = page.url().split("?")[0]!;

  // Untranslated posts show the Mongolian title on the English site.
  for (const path of [`/news/${slug}`, `/en/news/${slug}`, "/news", "/en/news", "/", "/en"])
    await showsWithin(`news published → ${path}`, contains(request, path, title));
  // The search index (searched in the browser) lists it too.
  for (const path of ["/search-index.json", "/en/search-index.json"])
    await showsWithin(`news published → ${path}`, contains(request, path, title));

  await page.goto(editUrl);
  await page.locator("#status").selectOption("draft");
  await page.getByRole("button", { name: "Хадгалах" }).first().click();
  await page.waitForURL(/\?saved=1/);
  for (const path of ["/news", "/en/news", "/", "/search-index.json"])
    await showsWithin(`news → draft → ${path}`, lacks(request, path, title));
  await showsWithin(`news → draft → /news/${slug} 404`, async () =>
    expect((await request.get(`/news/${slug}`)).status()).toBe(404),
  );
});

test("gallery: new album + photo → /gallery and the album page", async ({ page, request }) => {
  test.setTimeout(300_000);
  const title = `E2E цомог ${STAMP}`;
  const slug = `e2e-pr-album-${STAMP}`;
  await signInAsAdmin(page);
  await page.goto("/admin/gallery/new");
  await page.locator("#title").fill(title);
  await page.locator("#slug").fill(slug);
  await page.locator("#published").click();
  await page.getByRole("button", { name: "Хадгалах" }).first().click();
  await page.waitForURL(/\/admin\/gallery\/[^/]+\?saved=1/);
  await showsWithin("album published → /gallery", contains(request, "/gallery", title));
  await showsWithin("album published → /en/gallery", contains(request, "/en/gallery", title));

  const png = await sharp({
    create: { width: 640, height: 480, channels: 3, background: { r: 30, g: 120, b: 200 } },
  })
    .png()
    .toBuffer();
  await page
    .locator("#gallery-upload")
    .setInputFiles({ name: "e2e.png", mimeType: "image/png", buffer: png });
  await expect(page.getByText(/зураг нэмэгдлээ/)).toBeVisible({ timeout: 30_000 });
  const [img] = localQuery<{ thumb_url: string }>(
    `SELECT thumb_url FROM images WHERE album_id = (SELECT id FROM albums WHERE slug = '${slug}')`,
  );
  expect(img?.thumb_url).toBeTruthy();
  await showsWithin(
    "photo added → album page",
    contains(request, `/gallery/${slug}`, img!.thumb_url),
  );
});

test("members: leader shown → /about + /members; hidden → gone", async ({ page, request }) => {
  test.setTimeout(300_000);
  const name = `E2E Удирдагч ${STAMP}`;
  await signInAsAdmin(page);
  await page.goto("/admin/members/new");
  await page.locator("#group").selectOption("leadership");
  await page.locator("#role").fill("E2E үүрэг");
  await page.locator("#showPublicly").click();
  await page.locator("#consent").click();
  await page.locator("#name").fill(name);
  await page.getByRole("button", { name: "Хадгалах" }).first().click();
  await page.waitForURL(/\/admin\/members(\?|$)/);
  for (const path of ["/about", "/members", "/en/about", "/en/members"])
    await showsWithin(`leader shown → ${path}`, contains(request, path, name));

  await page.goto(`/admin/members?q=${encodeURIComponent(STAMP)}`);
  const row = page.locator("li", { hasText: name });
  await row.getByRole("button", { name: "Нуух" }).click();
  await expect(row.getByRole("button", { name: "Нийтэд харуулах" })).toBeVisible();
  for (const path of ["/about", "/members", "/en/members"])
    await showsWithin(`leader hidden → ${path}`, lacks(request, path, name));
});

test("settings: announcement banner → every page (mn + en)", async ({ page, request }) => {
  test.setTimeout(300_000);
  const [before] = localQuery<{ value: string }>(
    `SELECT value FROM settings WHERE key = 'announcement'`,
  );
  const text = `E2E зарлал ${STAMP}`;
  const textEn = `E2E notice ${STAMP}`;
  try {
    await signInAsAdmin(page);
    await page.goto("/admin/settings");
    const enabled = page.locator('input[name="announcement.enabled"]');
    if (!(await enabled.isChecked())) await enabled.check();
    await page.locator('[name="announcement.text"]').fill(text);
    await page.locator('[name="announcement.textEn"]').fill(textEn);
    await page.getByRole("button", { name: "Хадгалах" }).first().click();
    await expect(
      page.getByRole("status").filter({ hasText: "Тохиргоо хадгалагдлаа." }),
    ).toBeVisible();
    await showsWithin("announcement → /", contains(request, "/", text));
    await showsWithin("announcement → /en", contains(request, "/en", textEn));
    await showsWithin("announcement → /faq", contains(request, "/faq", text));
  } finally {
    const value = before ? before.value.replaceAll("'", "''") : null;
    localSql(
      value === null
        ? `DELETE FROM settings WHERE key = 'announcement'`
        : `UPDATE settings SET value = '${value}' WHERE key = 'announcement'`,
    );
  }
  // Put the site back through the admin path (the restore above is a direct SQL write).
  await page.goto("/admin/settings");
  await page.getByRole("button", { name: "Хадгалах" }).first().click();
  await expect(
    page.getByRole("status").filter({ hasText: "Тохиргоо хадгалагдлаа." }),
  ).toBeVisible();
  await showsWithin("announcement removed → /", lacks(request, "/", text));
});

test("recruitment: close → /join closed; open again → the form's period", async ({
  page,
  request,
}) => {
  test.setTimeout(300_000);
  // UB wall-clock value for <input type="datetime-local">.
  const ub = (t: number) => new Date(t + 8 * 3_600_000).toISOString().slice(0, 16);
  await signInAsAdmin(page);
  await showsWithin("recruitment open (setup) → /join", contains(request, "/join", "E2E элсэлт"));

  await page.goto("/admin/recruitment/e2e-period");
  await page.locator("#closesAt").fill(ub(Date.now() - 60_000));
  await page.getByRole("button", { name: "Хадгалах" }).first().click();
  await page.waitForURL(/\/admin\/recruitment\?saved=1/);
  await showsWithin("recruitment closed → /join", lacks(request, "/join", "E2E элсэлт"));
  await showsWithin("recruitment closed → /en/join", lacks(request, "/en/join", "E2E элсэлт"));

  await page.goto("/admin/recruitment/e2e-period");
  await page.locator("#closesAt").fill(ub(Date.now() + 7 * 86_400_000));
  await page.getByRole("button", { name: "Хадгалах" }).first().click();
  await page.waitForURL(/\/admin\/recruitment\?saved=1/);
  await showsWithin("recruitment reopened → /join", contains(request, "/join", "E2E элсэлт"));
});

test("FAQ: new question → /faq (mn + en); delete → gone", async ({ page, request }) => {
  test.setTimeout(300_000);
  const question = `E2E асуулт ${STAMP}?`;
  await signInAsAdmin(page);
  await page.goto("/admin/faq");
  const form = page.locator("form").last();
  await form.locator('[name="question"]').fill(question);
  await form.locator('[name="answer"]').fill("E2E хариулт.");
  await form.locator('[name="questionEn"]').fill(`E2E question ${STAMP}?`);
  await form.locator('[name="answerEn"]').fill("E2E answer.");
  const published = form.locator('[name="published"]');
  if (!(await published.isChecked())) await published.check();
  await form.getByRole("button", { name: /Хадгалах|Нэмэх/ }).click();
  await expect(
    page
      .getByText(question)
      .or(page.locator(`input[value="${question}"]`))
      .first(),
  ).toBeVisible();
  await showsWithin("FAQ added → /faq", contains(request, "/faq", question));
  await showsWithin("FAQ added → /en/faq", contains(request, "/en/faq", `E2E question ${STAMP}?`));

  const saved = page.locator("form", {
    has: page.locator(`[name="question"][value="${question}"]`),
  });
  await saved.getByRole("button", { name: "Устгах" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Устгах" }).click();
  await expect(page.locator(`[name="question"][value="${question}"]`)).toHaveCount(0);
  await showsWithin("FAQ deleted → /faq", lacks(request, "/faq", question));
});

/** The post in the home page hero (`data-home-hero` on its link), or null. */
async function heroSlug(request: APIRequestContext, path: string) {
  return /data-home-hero="([^"]+)"/.exec(await html(request, path))?.[1] ?? null;
}
const heroIs = (request: APIRequestContext, slug: string) => async () => {
  expect(await heroSlug(request, "/")).toBe(slug);
  expect(await heroSlug(request, "/en")).toBe(slug);
};

test("home hero: newest post with a photo, «Нүүрэнд тогтоох» pin and unpin; lists newest first", async ({
  page,
  request,
}) => {
  test.setTimeout(400_000);
  const pins = localQuery<{ id: string }>("SELECT id FROM news WHERE featured = 1");
  const slugA = `e2e-pr-hero-a-${STAMP}`;
  const slugB = `e2e-pr-hero-b-${STAMP}`;
  const png = await sharp({
    create: { width: 800, height: 600, channels: 3, background: { r: 200, g: 90, b: 40 } },
  })
    .png()
    .toBuffer();
  try {
    await signInAsAdmin(page);
    // Start without pins: cancel each with the one-click button on the news list.
    await page.goto("/admin/news");
    for (let i = 0; i < pins.length; i++) {
      const button = page.getByRole("button", { name: /Тогтоолтыг цуцлах|^Цуцлах$/ }).first();
      if (!(await button.isVisible().catch(() => false))) break;
      await button.click();
      await expect(page.getByText(/Тогтоолт цуцлагдлаа/).first()).toBeVisible();
      await page.reload();
    }
    await expect(page.getByRole("button", { name: /Тогтоолтыг цуцлах|^Цуцлах$/ })).toHaveCount(0);

    const create = async (title: string, slug: string) => {
      await page.goto("/admin/news/new");
      await page.locator("#title").fill(title);
      await page.locator("#slug").fill(slug);
      await page.locator("#excerpt").fill("E2E hero.");
      await page.locator(".ProseMirror").first().click();
      await page.keyboard.type("E2E hero.");
      await page
        .locator("#coverUrl")
        .setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: png });
      await expect(page.locator('input[name="coverUrl"]')).toHaveValue(/^\/media\//, {
        timeout: 30_000,
      });
      await page.locator("#status").selectOption("published");
      await page.getByRole("button", { name: "Хадгалах" }).first().click();
      await page.waitForURL(/\/admin\/news\/[^/]+\?saved=1/);
      return page.url().split("?")[0]!;
    };

    const editA = await create(`E2E hero A ${STAMP}`, slugA);
    await showsWithin("hero: new post A → / and /en", heroIs(request, slugA));
    await page.waitForTimeout(1100); // B is published a moment later
    const editB = await create(`E2E hero B ${STAMP}`, slugB);
    await showsWithin("hero: newer post B replaces A", heroIs(request, slugB));

    // Lists: newest publication date first (B before A).
    for (const path of ["/news", "/en/news", "/"]) {
      const text = await html(request, path);
      const a = text.indexOf(`/news/${slugA}"`);
      const b = text.indexOf(`/news/${slugB}"`);
      expect(b, `${path}: B listed`).toBeGreaterThan(-1);
      expect(a, `${path}: A listed`).toBeGreaterThan(-1);
      // On the home page the hero link (B) comes first anyway; check the «latest news» list.
      const listStart = path === "/" ? text.indexOf(`/news/${slugB}"`, b + 1) : 0;
      expect(text.indexOf(`/news/${slugB}"`, listStart), `${path}: B before A`).toBeLessThan(
        text.indexOf(`/news/${slugA}"`, listStart),
      );
    }

    // Pin A: it takes the hero although B is newer.
    await page.goto(editA);
    await page.locator('input[name="featured"]').check();
    await page.getByRole("button", { name: "Хадгалах" }).first().click();
    await page.waitForURL(/\?saved=1/);
    await showsWithin("hero: pin A → A", heroIs(request, slugA));
    await page.goto("/admin");
    await expect(page.locator(`[data-hero-status="${slugA}"]`)).toBeVisible();
    await expect(page.getByText("(тогтоосон)")).toBeVisible();

    // One click on the dashboard cancels the pin: back to the newest (B).
    await page.getByRole("button", { name: "Тогтоолтыг цуцлах" }).click();
    await showsWithin("hero: unpin → newest B", heroIs(request, slugB));
    await page.reload();
    await expect(page.locator(`[data-hero-status="${slugB}"]`)).toBeVisible();
    await expect(page.getByText("(хамгийн шинэ)")).toBeVisible();

    // B back to draft: the hero falls back to the next newest post with a photo (A).
    await page.goto(editB);
    await page.locator("#status").selectOption("draft");
    await page.getByRole("button", { name: "Хадгалах" }).first().click();
    await page.waitForURL(/\?saved=1/);
    await showsWithin("hero: B → draft → A", heroIs(request, slugA));
  } finally {
    localSql(
      [
        `DELETE FROM news WHERE slug IN ('${slugA}', '${slugB}')`,
        ...pins.map((p) => `UPDATE news SET featured = 1 WHERE id = '${p.id}'`),
      ].join("; "),
    );
  }
});
