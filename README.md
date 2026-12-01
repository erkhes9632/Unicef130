# 130 UNICEF Club

Website for the UNICEF club at School No. 130 in Ulaanbaatar. The club started in 2025, and this site is where we post news and events, show what we've achieved each year, and run membership sign-ups.

Live at **[130foreverychild.site](https://130foreverychild.site)** (Mongolian by default, English at `/en`).

## What's on the site

- **Public pages:** about, impact report, news, events, gallery, FAQ (shown once a question is published) and "how to support us". Available in Mongolian and English, light and dark. There is no contact form: the club's e-mail and Instagram are in the footer of every page and on `/support`.
- **Membership:** when enrollment is open, students sign in and apply. Admins review applications, and accepted students become members.
- **Member area (`/me`):** volunteer hours, event sign-ups and certificates.
- **Admin panel (`/admin`):** content, applications, users, attendance and site settings.

There are three kinds of accounts: applicants (anyone who has signed in), members, and admins. Admins can also use the member area.

## Stack

Next.js 16 (App Router, Server Actions) with TypeScript, Tailwind v4 and shadcn/ui. Translations use next-intl.

It runs on Cloudflare Workers through `@opennextjs/cloudflare`. Data is in D1 (through Drizzle) and images are in R2. Sign-in is handled by Clerk (Google or an email code, no passwords). I use Bun for everything, not npm or yarn.

```
src/app/[locale]   public pages
src/app/admin      admin panel
src/lib            logic and data access
src/db/schema.ts   database tables
drizzle/           migrations
messages/          mn / en translations
scripts/           helper scripts
tests/, e2e/       unit and Playwright tests
worker.ts          Worker entry + daily cron
```

## Running it locally

You need Bun 1.3 or newer. You don't need a Cloudflare account, because D1 and R2 are emulated locally.

```bash
bun install
cp .dev.vars.example .dev.vars    # add your Clerk *development* keys (pk_test_ / sk_test_)
bun run db:migrate:local
bun run report:import -- --local  # real content from private/ (otherwise the site starts empty)
bun run dev                       # http://localhost:3000
```

Sign in once, then make yourself an admin:

```bash
bun run admin:grant -- you@example.com --dev
```

Run `bun run hooks:install` once so that `bun run check` runs before every commit.

`bun run preview` runs the real Worker build on http://localhost:8787. Locally, Google Sheets sync is skipped.

### Useful commands

| Command                                   | What it does                                 |
| ----------------------------------------- | -------------------------------------------- |
| `bun run check`                           | lint, typecheck, format, knip, unit tests    |
| `bun run cf:build`                        | build the Worker bundle                      |
| `bun run preview`                         | run the Worker locally                       |
| `bun run test:e2e`                        | Playwright tests (needs preview running)     |
| `bun run db:generate`                     | create a migration after editing `schema.ts` |
| `bun run db:reset:local`                  | wipe and rebuild the local DB                |
| `bun run admin:grant -- <email> [--dev]`  | give someone admin                           |
| `bun run admin:revoke -- <email> [--dev]` | remove admin (won't remove the last admin)   |
| `bun run brand:assets`                    | generate favicon and OG image from the logo  |
| `bun run report:import -- --local`        | rebuild the yearly report content locally    |
| `bun run cache:warm [-- --url <site>]`    | fill the page cache (runs after `deploy`)    |

## Deploying

Deploys are done by hand. There's no CI. Check you're logged in to the right Cloudflare account first (`bunx wrangler whoami`).

```bash
git pull && bun install
bun run check && bun run cf:build
bunx wrangler d1 migrations list DB --remote   # anything pending?
bun run release                                # safe release, see below
```

If there's a new migration, back up first, then run `bun run db:migrate:remote` before releasing. If a migration drops a column or table, ship the code that stops using it first, and only run the migration after that.

**`bun run release`** never lets visitors see a version that hasn't passed its checks:

1. builds with `cf:build:release` — the public pages are **pre-rendered from the production
   database** (see Performance & caching) and the count is printed (`Pre-rendered: N pages`);
   a failed read or too few pages stop here, before anything is uploaded;
2. uploads the new version (its page cache is filled with those pages) and adds it at **0 %**
   next to the live one;
3. `cache:warm --version <new>` visits every page on it with the
   `Cloudflare-Workers-Version-Overrides` header (only these requests reach it): mostly cache
   hits; two failures of a kind in a row stop it at once and print why;
4. `smoke --version <new>` requests every public page (mn + en), `/sign-in` and `/join` twice,
   checks that pages answered `STALE` turn fresh within 45 s (read-only proof that admin edits
   reach the site) and checks the Clerk card in a browser (20 s each, one more try after a
   timeout);
5. only then gives the new version **100 %**, and runs `bun run smoke` against the live site.

If step 1, 3 or 4 fails, the new version is removed again (or never uploaded) and the live one
keeps 100 % — the first failing address, its status, ray id, the reason and the response body
are printed. If the live smoke test fails after the switch, it prints the rollback command
(`bunx wrangler versions deploy <previous>@100% --yes`, or `bunx wrangler rollback`).
`bun run release -- --dry-run` shows the commands without running them.

`bun run deploy` (release build → deploy → `cache:warm` → `smoke`) still exists for emergencies: it
switches all traffic first and only then checks, so a failure there means rolling back.

Why: a new version starts with an empty page cache, and a burst of first renders on the Free
plan (each 40–330 ms of CPU) gets requests stopped (Error 1102 / 503 — the release of
2026-11-29 lost every news and event page that way). Pre-rendering at build time and checking
before the switch mean visitors only ever get cached pages. A stopped render used to leave its page answering 500
in that isolate for every later request (2026-11-27, version 70bc22ea) — fixed by the bundle
patch below.

**Production resources**

- Worker: `unicef-club-130`
- D1: `unicef-club-130-db`
- R2: `unicef-club-130-media` and `unicef-club-130-opennext-cache`
- Cron: every minute — refreshes pages whose content changed with the clock, and once a day
  (from 03:00 Ulaanbaatar time) deletes expired rejected applications and old rate limits

### Backups

```bash
bunx wrangler d1 export DB --remote --output private/backup-$(date +%F).sql
bunx wrangler d1 time-travel info DB
bunx wrangler d1 time-travel restore DB --timestamp=<ISO time>
```

A restore rolls back the whole database, so export first. `private/` is gitignored because it contains member names.

### Secrets

Secrets go in with `bunx wrangler secret put <NAME>`. They never go in files, git or chat.

- `CLERK_SECRET_KEY`
- `CLERK_WEBHOOK_SIGNING_SECRET`
- `GOOGLE_*` (optional, for Sheets sync)
- `CF_ANALYTICS_API_TOKEN`, `CF_ACCOUNT_ID`, `CF_WEB_ANALYTICS_SITE_TAG` (optional, for the statistics page — see "Analytics")

Public config (`SITE_URL`, the Clerk publishable key) lives in `wrangler.jsonc` under `vars`.

**To rotate a secret:**

1. Create a new value in Clerk.
2. Run `secret put` with the new value.
3. Check that sign-in and the webhooks still work.
4. Delete the old value.

Rotate every secret when the person responsible for the site changes.

### Logs

`bunx wrangler tail --status error`, or Cloudflare dashboard → Workers → unicef-club-130 → Observability. Logs only contain IDs, never personal info.

## Admin access

**First admin:**

1. Sign in on the site once.
2. Run `bun run admin:grant -- <your-email>`. It asks for the production Clerk secret and doesn't store it.
3. Refresh the page. An **Admin** button appears in the header (on mobile, it's in the menu).

After that, new admins are added from **Admin → Users → Make admin**. The person has to sign in once first.

**Admin button not showing?**

- Make sure you're signed in with the right email (the error page shows which account you're using).
- Try "Sign out and sign in again".
- In Clerk, check that the user's public metadata contains `{"role":"admin"}`.
- Also check that the session token template still contains `{"role":"{{user.public_metadata.role}}"}`.

Admins can't demote, ban or delete themselves, and the last admin can't be removed. At least two people (the club lead and the supervising teacher) should have access to Cloudflare and Clerk, with 2FA turned on.

## Admin panel in short

- **Enrollment:** open and close dates, which grades can apply, extra questions and a capacity limit. While enrollment is open, a banner shows on the site.
- **Applications:** move each one through New → Reviewing → Interview → Accepted / Rejected / Waitlist, and export to CSV. Accepting an application makes the person a member.
- **Users:** search, correct a name and class («Нэр засах»), change roles, deactivate (can be undone) or delete for good. Deleting removes personal data, but the volunteer hours stay in the totals anonymously. People also fix their own name and class in «Миний мэдээлэл» (`/me`, or `/me/profile` for applicants); the name is written to Clerk and to D1, and a late Clerk webhook never undoes it (`users.profile_updated_at`).
- **Lists:** every admin list has the same filter bar: results update while typing (300 ms, from 2 letters), selects apply at once, filters stay in the address, 25 rows per page.
- **Events:** mark attendance. Marking someone as present adds their volunteer hours.
- **Home page hero:** the newest published post with a cover photo, automatically — a new post
  takes over as soon as it is published. «Нүүрэнд тогтоох» on a post pins it instead (several
  pins → the one saved last; `src/lib/news/hero.ts`). The dashboard and the news list show
  «Нүүрэнд одоо харагдаж байгаа: … (тогтоосон / хамгийн шинэ)», warn about other pins and cancel
  a pin in one click. Posts without a photo never take the hero. «Сүүлийн мэдээ» below lists the
  three newest posts and may repeat the hero post (by design: teaser vs. plain list).
- **Content:** news, gallery, FAQ, about page and site settings. Sections left empty are simply hidden. If an English field is empty, the Mongolian text is shown instead.
- **Menu:** grouped as Агуулга (news, events, gallery, About, support page, FAQ), Гишүүд (members, volunteer hours, enrollment, applications), Тайлан (yearly results) and Бусад (site settings, users). On phones the menu is a drawer and lists turn into cards.
- **Dashboard (Хяналтын самбар):** greeting, one status line, "Хийх зүйлс" (with the newest applications when there are any), quick actions, this school year's numbers, then the statistics with their own period selector ("Хугацаа:"; see "Analytics").
- **Forms:** required fields are marked, confusing fields have help text, long forms keep the save button in a sticky bar, every save shows a toast, and leaving with unsaved changes asks first.
- **Members:** organised by school year (year switcher, opens on the current year; «Удирдлага» then «Гишүүд»; past years editable, marked «Өмнөх жилийн мэдээлэл»). Names are hidden by default. «Нийтэд харуулах» (per year) asks the admin to confirm a parent's or guardian's consent (stored with the time and the admin) and refreshes the public pages within seconds. The bin removes a person from that year only; «Бүрмөсөн устгах» is on the edit page.
- **Шинэ хичээлийн жил эхлүүлэх** (dashboard, Сайтын тохиргоо, Гишүүд): choose the new year's leaders (existing or new people), optionally copy members (nobody by default), confirm. Nothing is deleted.
- **Support page:** Admin → «Дэмжих хуудас» edits the `/support` text; the contact e-mail and Instagram are in Сайтын тохиргоо.

Shortcuts: `Ctrl/⌘ + K` to search, `Ctrl/⌘ + S` to save.

**Audit log.** Every admin change is still recorded in the `activity_log` table (who, what, when;
ids instead of applicants' names) as a security record, but it isn't shown in the admin. A
developer can read it read-only, e.g. the last 50 entries:

```bash
bunx wrangler d1 execute DB --remote --command "SELECT datetime(created_at/1000,'unixepoch') AS at, user_id, action, summary FROM activity_log ORDER BY created_at DESC LIMIT 50"
```

**Renaming:** news, events and albums keep their old address after a rename (`slug_redirects`,
308 in mn and en). Once published, «Хаяг (URL)» is locked; «Хаяг өөрчлөх» unlocks it.

## Yearly report

The club's annual report (`private/report-<year>.docx`, never committed) is the source of the
report content: activities (news posts + past events), photo albums, official totals, home/impact
numbers, partners, the About story and the private member list (names and hours stay hidden).
Curated numbers, translations and photo decisions live in `scripts/report/content-<year>.ts`.

```bash
bun run report:import -- --local                 # parse → build → apply to the local D1 + R2
bun scripts/report/run-import.ts --local --dry-run
```

1. `scripts/report/parse-docx.ts` reads the .docx → `private/report-<year>.json` (no phone numbers)
   and `private/report-media/` (manifest, originals, WebP 1600 / 960 / 480 px, no EXIF/GPS).
   Every image needs a decision in `PHOTO_REVIEW`; differences with the .docx are printed.
2. `scripts/report/build-import.ts` → `private/import-<year>.sql` + `private/r2-upload-list.txt`.
3. `scripts/report/run-import.ts` applies the SQL and syncs R2 under `content/` (uploads changed
   objects, deletes unreferenced `content/` objects). Running it twice changes nothing.

**Wiped and rebuilt:** news, events, albums, images, impact numbers, slug redirects, members,
settings `stats` / `partners` and the report fields of `club` / `page.about`. Rows linked to an
account, an application, an event sign-up or logged hours are kept. **Never touched:** users,
applications, enrollment rounds, sign-ups, logged hours, audit log, rate limits, messages, FAQ and
all other settings.

Production (only by hand, after a backup):

```bash
bunx wrangler d1 export DB --remote --output private/backups/before-import-$(date +%F-%H%M).sql
bun run db:migrate:remote        # before deploying code that reads new columns (e.g. images.alt_en)
bun scripts/report/run-import.ts --remote --dry-run
bun scripts/report/run-import.ts --remote --confirm-production   # refuses without a backup < 60 min
```

The import writes to D1 directly, so cached pages pick it up at their next hourly refresh. To show
it right away, save anything in the admin panel (every admin save refreshes the public pages) or
redeploy. Roll back with the backup or D1 Time Travel
(`bunx wrangler d1 time-travel restore DB --timestamp <before-import>`).

## Analytics

Admin → **Хяналтын самбар** (`/admin`) shows two kinds of numbers below the to-do box:

- **Visitors** from Cloudflare Web Analytics: visits, pages viewed, top pages, where people come
  from, countries, devices and site speed. It uses no cookies and stores no personal data, so no
  cookie banner is needed (this is also stated on `/privacy`).
- **Club numbers** from the database: new accounts, applications, volunteer hours, content.
  Totals only, never names. Membership figures are labelled by source: the annual report's
  numbers (Admin → Жилийн үр дүн, "total" row: joined / active / hours — the public pages show
  these) and the members who have a website account.

The page loads a small JSON summary from `/api/admin/stats` (admins only) and draws the charts
in the browser; visitor numbers are cached for 10 minutes. "CSV татах" downloads the same totals.

**Setup (free):**

1. Cloudflare dashboard → _Analytics & Logs_ → _Web Analytics_ → _Add a site_ →
   `130foreverychild.site` → automatic setup. Note the **site tag**.
2. _My Profile_ → _API Tokens_ → _Create token_ → custom token with **Account › Account
   Analytics › Read** only, for this account.
3. Copy the **account ID** (Workers overview, right side).
4. `bunx wrangler secret put CF_ANALYTICS_API_TOKEN`, `CF_ACCOUNT_ID`,
   `CF_WEB_ANALYTICS_SITE_TAG`, then deploy.

Without these secrets (or if the API fails) the visitor tiles and charts are hidden and one small
line says they aren't connected; everything else still works. Locally, leave them empty in
`.dev.vars`.

## Google Sheets (optional)

New applications can also be copied to a Google Sheet. Without these secrets the sync is skipped
and applications are stored in D1 only.

1. Google Cloud → new project → enable the **Google Sheets API** → service account → key (JSON).
2. Create the sheet, share it with the service account's e-mail as **Editor**, add a tab
   `Applications`.
3. `bunx wrangler secret put GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`
   (the JSON's `private_key`) and `GOOGLE_SHEET_ID`. Delete the JSON file afterwards.
4. Admin → Өргөдлүүд shows «Sheets-д илгээх»; `/privacy` mentions the sheet automatically.

## Performance & caching

The site runs on the Workers **Free plan**: 10 ms of CPU per request. Rendering a page takes far
more than that, so visitors should only ever get cached pages.

- **Public pages** (`app/[locale]`) are ISR: rendered on the first visit (or pre-rendered by
  the release build), then served from the OpenNext page cache in **R2** (one copy for every
  data centre). `worker.ts` answers repeat visits from a per-data-centre Cache API copy
  (`EDGE_TTL`, 60 s, fresh `HIT` pages only) before OpenNext even loads (about 1–2 ms of CPU).
  Images under `/media/` come straight from R2 with a one-year `immutable` cache header.
- **Admin edits reach the site within seconds** (`src/lib/admin/revalidate.ts`, measured locally
  ≤ 1 s, `e2e/public-refresh.e2e.ts`):
  1. the action marks the cache tags of the sections that show the content stale
     (`revalidateTag(tag, "max")`, table `revalidations`; `AFFECTS` in
     `src/lib/cache/public-sections.ts`: `revalidatePublic("albums")` → home, gallery, events,
     news; settings, FAQ and enrollment mark every page);
  2. after the response (`after`) it requests those pages (mn + en, the item's own pages first)
     through the Worker itself (`WORKER_SELF_REFERENCE`, `src/lib/cache/warm.ts`) and drops their
     data-centre copies: each stale page is handed to the Durable Object queue and re-rendered
     at once (40–450 ms of CPU in that background request, never in a visitor's), a new page
     (new news post) is rendered by that request.
     Visitors keep getting the cached page meanwhile. In the editor's data centre the new page shows
     as soon as its re-render is done (a few seconds); in other data centres after at most
     `EDGE_TTL` (60 s).
- **No regional cache** (`withRegionalCache` was removed, 2026-11-30): its per-data-centre copies
  were only replaced in the data centre that re-rendered the page (the queue's Durable Object),
  so Ulaanbaatar visitors kept the old page for 30–60 minutes after every admin edit, and the
  queue skipped further re-renders as "already done".
- **Queue without its SQLite sync table** (`NEXT_CACHE_DO_QUEUE_DISABLE_SQLITE=true`): the table
  skips a re-render when its last success (rounded to seconds) looks newer than the stale page,
  which left pages stale for good. Running re-renders are still de-duplicated in memory; one at a
  time (`NEXT_CACHE_DO_QUEUE_MAX_REVALIDATION=1`).
- **Time-based changes** (`src/lib/jobs/scheduled.ts`, cron every minute): a scheduled news post
  going live, an event starting/ending or closing sign-up, a recruitment period opening or
  closing (banner, `/join`), 1 September (school year) and 1 January (footer year) mark and
  refresh exactly the affected pages (`src/lib/cache/public-clock.ts`), within a minute. Member
  sign-ups refresh the event page (places left); application changes refresh `/join` (places
  left) and, when a "close when full" period fills up or frees a place, every page (banner).
  Pages also refresh every hour (`revalidate = 3600`) as a safety net.
- **Admin → Тохиргоо → «Автомат ажлууд»** shows when the cron last ran (settings row `jobs`).
- **Host header:** every request the Worker passes to the app carries a Host (`withHost` in
  `worker.ts`); OpenNext puts it into the background re-render message, and without it the
  Durable Object failed and stale pages never refreshed.
- **Releases pre-render the public pages** (`src/lib/prerender.ts`): a new version starts with
  an empty page cache, and a first render on the Worker costs 30–60 ms of CPU locally (several
  times that on Cloudflare) — the Free plan stops such renders after a short burst (release of
  2026-11-29: every news and event page answered 503 during the pre-warm). `bun run release`,
  `deploy` and `upload` build with `bun run cf:build:release` (`PRERENDER_PUBLIC=release`):
  `next build` renders every locale's sections, the signed-out `/join` and the `/sign-in` shell,
  plus every news, event and album page from the production database (the Clerk publishable
  key comes from the `wrangler.jsonc` vars at build time, `next.config.ts` — without it the
  cached `/join` had no Clerk and the release smoke failed, 2026-11-29), read through the `prerender` environment in `wrangler.jsonc` (remote D1,
  SELECTs only; `.dev.vars.prerender` keeps the local `.dev.vars` out), and the upload puts them
  into the new version's page cache. The Worker then serves them as cache hits (~2–5 ms of CPU;
  measured on every news and event address). The build stops if the data is not production's,
  and the release stops before uploading if too few pages were pre-rendered.
  `PRERENDER_PUBLIC=local bun run cf:build` does the same with the local data, for measuring
  only. Other builds pre-render nothing (pages render on their first visit, ISR).
- **Cache warm-up** (`bun run cache:warm`, run by `release` on the new version at 0 % and by
  `deploy`): every page from the sitemap, one at a time, each response read to the end. No pause
  after a cache hit, `--pause` seconds (default 5) after a page the Worker had to render. Two
  failures of the same kind in a row (`/news/*`, or a section in mn and en) stop it at once,
  with the reason (Cloudflare's CPU stop = 503 / error 1102) and the body of the first
  failure; a single failure is tried once more at the end. Any failure → exit 1 (the release
  then removes the new version again).
- **Unknown URLs:** `worker.ts` answers them with a static HTML file per language
  (`public/errors/404.html`, `404-en.html`, status 404) — a path no route can match, or a
  news/event/album address whose slug (or old slug) isn't in D1 (`src/lib/not-found-route.ts`).
  No database, no sign-in code, no rendering: a 404 can't fail. The files are generated from
  `messages/*.json` and the theme colours with `bun run brand:404` (a test checks they match). A new public page section must be added to `PAGE_SEGMENTS` (a test checks it).
- **Admin pages** are rendered per request (about 18–23 ms CPU locally whatever the list size;
  lists are 25 rows, counts are SQL `count()`), the statistics come as small JSON (~5 ms).
- **Cold start:** `worker.ts` loads the Next.js server, every route module and the proxy when the
  isolate starts (startup has its own CPU limit; about 90 ms locally). Loaded lazily, the first
  request of an isolate paid for it, and if that request was stopped (Error 1102, or a visitor
  leaving), the half-finished, isolate-wide work broke the other requests of that isolate with
  empty 500s ("This promise was created by a request that has since ended"). For the same
  reason every app response is finished with `waitUntil` even when the visitor leaves
  (`src/lib/finish-request.ts`). `e2e/cold-cache.e2e.ts` checks the first request after a cache
  purge for every public page.
- **No render shared between requests** (`scripts/patch-bundle.ts`, run by `bun run cf:build`,
  so preview, upload, release and deploy ship the same bundle): Next.js' ResponseCache let every
  request for a page wait for the render another request had started. When Cloudflare stopped
  that request (Error 1102), its render never settled and the page answered an empty 500 for
  every later request of that isolate — the production-only outage of 2026-11-27 (detail pages,
  `/en`, `/sign-in`). The patch makes each request render (or read the cache) itself; the build
  fails if Next.js changes and the patch no longer applies. Tested with Next's own ResponseCache
  in `tests/bundle-patch.test.ts`. Re-check after every Next.js upgrade.
- **Links into account areas** are full page loads (`Link` in `src/i18n/navigation.ts` turns
  them into a plain `<a>`): the proxy's CSP that lets Clerk load only arrives with a full page,
  and a client-side navigation from a public page left /sign-in without its card (2026-11-28).
  `bun run smoke` checks the card in a real browser (signed out, within 20 s, one more try after a timeout): /sign-in,
  /en/sign-in, «Нэвтрэх» clicked on / and /en, and /join.
- **Account areas:** `/admin` is rendered per request. The
  proxy runs only there and decides per request; `/join` for signed-out visitors (the same view
  for everyone) and the `/sign-in` shell (Clerk runs in the browser) are cached. The data-centre
  copy never stores account areas or responses with cookies (`tests/caching.test.ts`).
- **/sign-in and signed-out /join** also get a data-centre copy (`shellCopyKey` in
  `src/lib/edge-cache.ts`, `worker.ts`): one copy per path (the query, e.g. `redirect_url`, is
  read by Clerk in the browser), kept with the proxy's Clerk CSP, used only without a Clerk
  session cookie, dropped with the page on every refresh (`edgeCopyKeys`). A rush of visitors when
  recruitment opens then costs ~0–2 ms CPU each instead of 10–20 ms (proxy + cache read). On a
  copy miss, the proxy answers signed-out /join without running Clerk at all.
- **Signed-in /join** is a cached page too (`app/[locale]/join/member`, the proxy rewrites signed-in
  visitors there, data-centre copy `?edge-member` chosen by Clerk's cookie hint): every piece the
  page can show (hero texts, notices, side panel, the form's settings) is pre-rendered, and
  `components/join/join-screen.tsx` loads the account's own data from `/api/join/state`
  (`lib/recruitment/join-personal.ts`: role, block, e-mail, name to prefill, own applications with
  their public status) and picks the screen with `lib/recruitment/join-screen.ts` (the same rules
  as before, unit-tested). The form still submits through the Server Action and then reloads
  only that data. The proxy marks its rewrites with `x-join-view`, so the visitor view (an
  expired session) is never stored as the signed-in copy. Placeholders while the data loads,
  «Дахин оролдох» after a failed load (`e2e/join-shell.e2e.ts`). A rush of signed-in applicants
  then costs ~0–3 ms for the page plus one ~5 ms API call each, instead of a ~22 ms render.
- **Member area** (`/me`, `/me/profile`, `/me/certificate`) is cached HTML too, the same for
  everyone: the proxy still sends visitors without a session to sign in, worker.ts serves
  signed-in visitors a data-centre copy (`?edge-me`), and `components/me/me-screen.tsx` draws the
  page from `/api/me` (`lib/members/me-state.ts`: the person's own hours, sign-ups, profile values;
  accounts without a role are re-checked against Clerk and sent to /join, like `requireMember`).
  Sign-up, profile save and delete still use the same Server Actions, which no longer call
  `revalidatePath` (that re-rendered the whole page in the action's response); the page reloads
  only the person's data. Placeholders while loading, «Дахин оролдох» after a failed load
  (`e2e/me-shell.e2e.ts`). `PageHero` uses next-intl hooks so it renders on both sides.
- **Sign-in:** before switching the session, clerk-js awaits `window.__internal_onBeforeSetActive`,
  which @clerk/nextjs sets to its Server Action `invalidateCacheAction` (deletes a dummy cookie so
  Next.js drops the client router cache). That POST re-rendered the whole /sign-in page on the
  Worker (~14 ms locally, 63 ms seen in production) once per sign-in. /sign-in replaces the hook
  with a no-op (`components/auth/skip-cache-invalidation.tsx`; account links are full page loads
  and Clerk still calls `router.refresh()`). If a Clerk update renames it, Clerk's default comes
  back (safe): `tests/clerk-internals.test.ts` and `e2e/sign-in-flow.e2e.ts` (no POST to /sign-in)
  catch it. Re-check after every @clerk/nextjs upgrade.
- **Search** runs in the browser: `/search` is a cached page (the same HTML for every `?q`, one
  data-centre copy, `edgeCopyUrl`) and the results come from `/search-index.json` /
  `/en/search-index.json` (`app/[locale]/search/index.json`, card fields only), searched with
  `lib/search/match.ts` (same fields, order and limits as the old server search). The index is
  built per request (~4 ms) and kept as a data-centre copy for 60 s like the crawler files; edits
  to news, events, albums, About or site-wide settings drop and rebuild it
  (`SEARCH_INDEX_PATHS`). Not ISR on purpose: OpenNext re-renders a stale route handler at its
  internal address `/mn/search/index.json`, which redirects. A search used to be a full render
  (16–21 ms locally, 38–96 ms in production); now 0–2 ms. Placeholder cards show while the index
  loads, «Дахин оролдох» after a failed load (`e2e/search.e2e.ts`).
- **In-app navigation and prefetches** (`?_rsc=…` with `rsc: 1`) of public pages get a
  data-centre copy of the cached RSC payload (`rscCopyKey`, `toRscCopy`): ~0–2 ms instead of
  2–12 ms. The key is a hash of the headers that change the response (`Next-Router-*`,
  `Next-Url`), never the `_rsc` value a client can set (no cache poisoning). These copies can't
  be listed, so an edit reaches in-app navigation within EDGE_TTL (60 s) even in the editor's
  data centre; full page loads see it at once.
- **Prefetch and LCP images:** an `<img fetchpriority="high">` rendered by a Server Component puts
  a preload hint into the RSC payload, so a _prefetch_ of that page downloaded its hero photo.
  Priority images go through `components/common/priority-img.tsx` (client component); LCP covers
  use 60vw on phones (the 960 px file) and other images `fetchpriority="low"`.
- **JavaScript on public pages:** about 213 kB gzip (React + Next.js runtime ≈ 150 kB, next-intl
  ≈ 12 kB, the rest is the header, footer and page components). No toast library, menu library,
  Clerk or chart code on public routes; the mobile drawer and the signed-in account menu load
  only when used (`tests/design.test.ts` guards this). Account areas add Clerk (/join, /sign-in:
  about 360–410 kB gzip).
- To measure: `bunx wrangler tail` shows `cpuTime` per request; locally, start
  `bunx wrangler dev --inspector-port 9230` and profile with Chrome DevTools (or the V8 profiler
  over the inspector socket; a request with `x-prerender-revalidate: <previewModeId>` forces a
  fresh render, `cloudflare-workers-version-overrides` skips the data-centre copy like the
  release pre-warm).

## Privacy

Most of our users are students under 18, so we keep things minimal. More details are on `/privacy`.

- We only collect what forms actually need. From Google we only take name, email and photo.
- Only admins can see applications, phone numbers and messages.
- Member names are shown publicly only with parental consent. Individual volunteer hours are never public.
- Rejected applications are deleted automatically 90 days after enrollment closes (this can be changed).
- Don't share CSV exports or backups, and never commit `private/` or `.dev.vars`.

## Handing over to next year's team

1. The new lead signs in, and a current admin makes them an admin.
2. Deactivate the outgoing team's accounts. Don't delete them, so the history stays.
3. Update who has access to Cloudflare, Clerk and GitHub. Keep at least two people on each.
4. Rotate the secrets.
5. Write down when the domain renews and who pays for it.
6. Run «Шинэ хичээлийн жил эхлүүлэх» (Admin → dashboard) to set up the new team, create the new
   school year's enrollment and add last year's report.
7. Read this file and `DEPLOY_CHECKLIST.md`, and try publishing a test news post.

## Notes for developers

- Code, comments and commit messages are in English (Conventional Commits). All UI text goes in `messages/*.json`.
- Permissions are checked on the server. For pages, use `requireAdmin()` and `requireMember()`. For server actions, use `assertAdmin()` and `assertMember()`. Both live in `src/lib/auth/session.ts`. The proxy (`src/proxy.ts`) only runs for the account areas and only checks whether someone is signed in.
- Clerk only loads on the sign-in, join, me and admin routes. Public pages are cached, so the header shows the sign-in state from a display-only cookie (`src/lib/auth/role-hint.ts`); access is always decided on the server.
- Public pages must stay cacheable: no `headers()`, `cookies()` or `searchParams` in `app/[locale]` (except the account pages, which say `dynamic = "force-dynamic"`). Filters read the query string in the browser (`useUrlQuery`).
- Use `logger` instead of `console`, and log IDs, not personal info.
- Translations: a missing key throws in development, tests and `next build` (`src/i18n/missing-message.ts`);
  `tests/messages.test.ts` scans every `t("…")` (missing keys, unused keys, client components reading a
  namespace that isn't sent to the browser — `src/i18n/client-namespaces.ts`). Pass server-rendered
  labels to client components instead of adding big namespaces to every page.
- Forms that call Server Actions use `useSafeActionState` (`src/hooks/use-safe-action-state.ts`): a
  dropped connection keeps the form and its values and shows a message instead of the error page.
- After touching auth, run `bun run preview` and `bun run test:e2e`.

## Design system

Design v3: bright, colourful and rounded. A white page (`#0E1116` in dark mode), one action blue, and three light accent fills that carry meaning: Нөлөөлөл (advocacy) is sky, Боловсрол (education) is lavender, Хандив (fundraising) is yellow; yellow is also the «Гишүүн болох» colour. One typeface, Onest (self-hosted subset with Ө ө Ү ү, `bun run fonts`).

- **Tokens only.** Colours and surfaces are CSS variables in `src/app/globals.css` (`:root` and `.dark`, mapped onto the shadcn variables): `background`, `surface-1`, `surface-2`, `card`, `border`, `foreground`, `muted-foreground`, `dim`, `primary`, `link`, `sky`, `lavender`, `yellow`, `on-accent`, `footer`, status colours and `shadow-float`. Components use token classes (`bg-surface-1`, `text-link`, `bg-sky text-on-accent`…), never raw hex; `lib/category-colors.ts` maps a category to its fill. Inside an accent fill, text and links are always the dark ink (both themes). `tests/design.test.ts` fails on raw colours, v2 colour names, gradients, all-caps, heavy headings and tilted photos.
- **Contrast.** Every text and background pair passes WCAG AA in both themes; the accent fills keep dark text in dark mode too.
- **Shared components:** shadcn/ui (Button, Badge, Card, Table, ToggleGroup, Tooltip, DropdownMenu, Dialog, Sheet, Sidebar) restyled through the tokens; `ClubMark` (three dots from the logo), `Eyebrow` (chip with the mark), `SectionHeading` (two-tone: second line dim), `TextLink`, `PageHero` (breadcrumb, H1, lead), `CoverImage` (a surface block with a small image icon until a photo exists), `PhotoMarquee` (home, CSS only), `EmailText`, `BrandLockup` / `BrandLogo`.
- **Shape.** Pills (`rounded-full`) for buttons (50 px large / 42 px small, 44 px on touch), chips, tags, filters, toggles and avatars; inputs 14 px; cards and tables 20 px (`rounded-lg`); photos 22–24 px (`rounded-2xl`); hero photo and category cards 28 px (`rounded-3xl`); bands 32 px (`rounded-4xl`). No shadows except floating layers (`shadow-float`). Button variants: blue, yellow, outline (1.5 px ink), ink.
- **Type.** Headings 700, tracking −0.035em (hero −0.045em): `type-hero` 76/78 → 48/52, `type-h1` 60/62 → 40/44, `type-h2` 52/56 → 36/40, `type-lead` 19/30, body 16/26, sentence case only; numbers and dates use tabular figures. Icons: lucide, stroke 1.8.
- **Motion.** 150–200 ms fades only (`.reveal`, `.reveal-group`), driven by `components/layout/reveal-observer.tsx`; hover: buttons fade to 88 %, card titles underline, nav items get a `surface-1` pill. The home photo marquee (55 s / 65 s, opposite directions) pauses on hover and stops (scrollable) under reduced motion and on touch screens.
- **Languages.** Every string lives in both `messages/mn.json` and `messages/en.json` (a test checks that they match). On English pages, news or events without an English version are shown in Mongolian with an "Available in Mongolian" badge.
- **Header.** Sticky, translucent with blur, 76 px (64 px below 1024 px): logo mark + two-line name, pill menu items with dropdown cards (hover, click, keyboard), search, the language button, theme, the outline «Админ» pill for admins, then the avatar menu or the ink «Нэвтрэх» pill. Below 1024 px a Sheet holds everything, with the yellow «Гишүүн болох» while membership is open.
- **Footer.** Always dark: brand, Цэс, Оролцох, Холбоо барих (copy e-mail with a «Хуулагдлаа» toast), bottom bar.
- **Admin.** Canvas `surface-1`, white cards (20 px). shadcn Sidebar (`components/ui/sidebar.tsx` + `components/admin/admin-sidebar.tsx`): 256 px, collapses to a 76 px icon rail (Tooltips, a club-orange dot for new items), slides out over the content on hover when collapsed, remembered in the `sidebar_state` cookie, Ctrl/⌘ + B, a Sheet on phones; active item ink fill, yellow count pills, footer: a row of 32 px icon buttons (theme, «Сайтыг шинэ цонхонд нээх») and the account card (`components/admin/admin-user-menu.tsx`: avatar, name + «Админ» pill, e-mail cut with «…»; the whole card opens a menu — «Бүртгэл» (Clerk), «Сайт (Монгол)», «Сайт (English)», «Гарах»); collapsed: the same icons stacked and the avatar, each with a tooltip. The admin panel is Mongolian only. «Өнөөдөр» (`/admin`) shows four KPI cards, the to-do list, this week, the latest news and the school year; the full statistics are on `/admin/statistics`.

## School years

The club runs by school year, 1 September – 31 August (Ulaanbaatar time), stored as `2025-2026`
and shown as `2025–2026`. One helper: `src/lib/school-year.ts` (SQL forms in
`school-year-sql.ts`). «Одоогийн хичээлийн жил» (Сайтын тохиргоо) is empty by default = the year
of today; an admin can set it to start the new year early (the wizard does this when needed).

- Members: a person lives in `members`; their membership per year in `member_years` (role
  Удирдлага/Гишүүн, position, order, `show_publicly`, consent). Hours stay on the person
  (`volunteer_hours.school_year`) and are summed per year. `members.group/role/sort_order/
show_publicly` are the pre-0012 values, kept until a later cleanup migration.
- `/members` and «Бидний тухай» show the current year's team; until it has one, the latest year
  with a team plus "… оны баг удахгүй нэмэгдэнэ". Earlier years are under «Өмнөх жилүүд».
- News, events and albums take their year from their date (computed in SQL). Public lists are
  grouped per year, newest first, with `?year=` chips; admin lists have a year filter.
- Accepted applications join the current year.

## Showing student names

Students' names are hidden by default (most members are minors). There is no global switch: each
member's «Нийтэд харуулах» for a school year (Admin → Гишүүд) decides. Turning it on asks the
admin to confirm that a parent or guardian agreed; the confirmation is stored per year
(`member_years.consent_confirmed_at`, `consent_confirmed_by`). Leaders then show with their name on «Бидний тухай» and `/members`,
other members in the `/members` "Манай гишүүд" list. Individual hours are never public.

## Logo

The club has one official logo (globe with 130, hands, children, laurel, book, ribbon). The kit
lives in `public/brand/`; every SVG has a transparent background and real cut-outs, so nothing
goes behind it. Use the files as they are: no redrawing, recolouring, stretching or effects.

| File                                                         | Used for                                                                                                                                                          |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `logo-horizontal-{mn,en}-{light,dark}.svg`                   | header from `lg` up (44 px tall); `/en` uses `en`                                                                                                                 |
| `logo-compact-{mn,en}-{light,dark}.svg`                      | header below `lg` (32 px tall)                                                                                                                                    |
| `logo-stacked-{light,dark}.svg`                              | footer (120 px), sign-in, `/join` visitor card and `/me` empty state (140 px), certificate (light file, 112 px)                                                   |
| `logo-mark-{light,dark}.svg`                                 | admin sidebar (40 px, mark only when collapsed), 404 + error pages (120 px), admin loading (56 px), empty list states (64 px), Clerk card (`logo-mark-light.svg`) |
| `logo-stacked-white.svg`, `logo-*-mono.svg`                  | on photos / coloured bands; print                                                                                                                                 |
| `favicon.svg` (= the mark) + `favicon-32/48/180/192/512.png` | favicon (SVG + 32 px fallback), apple-touch-icon (180), manifest icons (192, 512)                                                                                 |
| `app-icon-1024.png`, `avatar-1080.png`                       | not used by the site: social media profile / app stores                                                                                                           |
| `logo-stacked-light-1200.png`                                | source of the share images (`bun run brand:assets`)                                                                                                               |

In code, use `BrandLockup` (server components; picks the `mn`/`en` file from the locale) or
`BrandLogo` (anywhere, locale passed in) from `src/components/brand/`. Both theme files are
rendered and CSS shows the right one (`dark:hidden` / `hidden dark:block`), with fixed `width` and
`height` (no layout shift). Alt text is the club name, or empty when the same name is visible
next to the logo.

**Swapping a file:** replace it in `public/brand/` with the same file name (same artboard; if the
proportions change, update `RATIO` in `src/components/brand/brand-logo.tsx` from the new
`viewBox`). Then run `bun run brand:assets` (rebuilds `public/og-default.png`,
`public/og-default-en.png` and `public/favicon.ico`), check, and deploy. Browsers may keep the old
file for up to a day (`public/_headers`).

The school's own logo is separate: Admin → Site settings → «130-р сургуулийн лого». It appears
small on the About page only.
