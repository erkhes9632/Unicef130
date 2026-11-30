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

  await page.goto(editUrl);
  await page.locator("#status").selectOption("draft");
  await page.getByRole("button", { name: "Хадгалах" }).first().click();
  await page.waitForURL(/\?saved=1/);
  for (const path of ["/news", "/en/news", "/"])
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
