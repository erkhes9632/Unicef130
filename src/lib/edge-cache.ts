/**
 * Data-centre copy of cached public pages (Workers Cache API), used by worker.ts before the
 * OpenNext app is even called. Only GETs of public pages that came out of the ISR cache are
 * copied (their HTML and their RSC payloads for in-app navigation); account areas, API, Server
 * Action requests and files never are (crawler files and the search index: see fileCacheable).
 */
/**
 * Seconds a data-centre copy is served. Admin edits drop the copies of the editor's data centre
 * at once; in other data centres an edit shows after at most this long.
 */
export const EDGE_TTL = 60;

const NOT_A_PUBLIC_PAGE =
  /^\/(?:(?:en|mn)\/)?(?:me|join|sign-in|sign-out)(?:\/|$)|^\/(?:admin|api|auth|media|brand|_next|cdn-cgi)(?:\/|$)/;
const ORIGINAL_CACHE_CONTROL = "x-origin-cache-control";

/** Requests that must always reach the app (see edgeCacheable). */
function mustReachApp(request: Request) {
  if (request.method !== "GET") return true;
  const h = request.headers;
  // RSC navigations, Server Actions and the background re-render (x-prerender-revalidate)
  // always reach the app.
  // A request pinned to a not-yet-live version (release pre-warm, see scripts/release.ts) must
  // neither read nor leave a copy: the copy would be served to visitors of the live version.
  for (const name of [
    "cloudflare-workers-version-overrides",
    "rsc",
    "next-action",
    "next-router-prefetch",
    "next-router-state-tree",
    "x-prerender-revalidate",
  ])
    if (h.has(name)) return true;
  const url = new URL(request.url);
  return (
    url.searchParams.has("_rsc") ||
    [...url.searchParams.keys()].some((k) => k.startsWith("__clerk"))
  );
}

/** The search page: the same HTML for every query (the browser reads `?q`). */
const SEARCH_PAGE = /^\/(?:en\/)?search$/;

export function edgeCacheable(request: Request) {
  if (mustReachApp(request)) return false;
  const url = new URL(request.url);
  return !NOT_A_PUBLIC_PAGE.test(url.pathname) && !/\.[^/]+$/.test(url.pathname);
}

/**
 * The URL a page's data-centre copy is stored under: the request URL, except for /search,
 * whose cached page doesn't depend on the query (one copy instead of one per search).
 */
export function edgeCopyUrl(request: Request): string {
  const url = new URL(request.url);
  return SEARCH_PAGE.test(url.pathname) ? `${url.origin}${url.pathname}` : request.url;
}

/** Headers that change an RSC response (Next's `Vary` list for app routes). */
const RSC_VARY = [
  "next-router-prefetch",
  "next-router-segment-prefetch",
  "next-router-state-tree",
  "next-url",
];

/**
 * Data-centre copy key of an RSC request for a public page (in-app navigation and link
 * prefetches: `?_rsc=…` with the `rsc: 1` header), or null when it must reach the app.
 *
 * The key is built from the headers that change the response — never from the `_rsc` value,
 * which the browser computes from them but anyone can set: a copy stored under a key that
 * didn't match its headers would be served to other visitors (cache poisoning).
 */
export async function rscCopyKey(request: Request): Promise<string | null> {
  if (request.method !== "GET" || request.headers.get("rsc") !== "1") return null;
  const h = request.headers;
  for (const name of [
    "cloudflare-workers-version-overrides",
    "next-action",
    "x-prerender-revalidate",
  ])
    if (h.has(name)) return null;
  const url = new URL(request.url);
  if ([...url.searchParams.keys()].some((k) => k !== "_rsc")) return null;
  if (NOT_A_PUBLIC_PAGE.test(url.pathname) || /\.[^/]+$/.test(url.pathname)) return null;
  const vary = RSC_VARY.map((name) => `${name}:${h.get(name) ?? ""}`).join("\n");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(vary));
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${url.origin}${url.pathname}?edge-rsc=${hash}`;
}

/** A copy of a cached page's RSC payload, or null (not from the ISR cache, cookies, errors). */
export function toRscCopy(response: Response, ttl: number): Response | null {
  if (!(response.headers.get("content-type") ?? "").startsWith("text/x-component")) return null;
  return toCachedCopy(response, ttl);
}

const SIGN_IN = /^\/(?:en\/)?sign-in$/;
const JOIN = /^\/(?:en\/)?join$/;
/** The member area's pages (cached; the person's data comes from /api/me). */
const MEMBER_AREA = /^\/(?:en\/)?me(?:\/(?:profile|certificate))?$/;
/** Same test as the header hint (lib/auth/role-hint.ts): Clerk's `__client_uat` > 0. */
const SIGNED_IN = /(?:^|;\s*)(?:__client_uat(?:_[\w-]+)?=[1-9]\d*|__session(?:_[\w-]+)?=)/;

/**
 * Account-area pages that are the same for everyone in a group: the sign-in screen (Clerk draws
 * the card in the browser; `redirect_url` is read there too), /join for visitors without a
 * session (the cached guest view) and /join for signed-in visitors (the cached signed-in view;
 * the account's own data comes from /api/join/state), and the member area /me, /me/profile and
 * /me/certificate for signed-in visitors (their data comes from /api/me; `?year` is read in the
 * browser). Their data-centre copy keeps the proxy's
 * headers (the CSP that allows Clerk), so a rush of visitors when recruitment opens never runs
 * the proxy or Next.js. Returns the copy's key, or null when the request needs the app (Clerk
 * handshake parameters, RSC, version pins…).
 *
 * The signed-in copy is chosen by the cookie only (Clerk's hint, not a verified session): it
 * holds nothing personal, and the browser shows the visitor view when Clerk finds no session.
 */
export function shellCopyKey(request: Request): string | null {
  if (mustReachApp(request)) return null;
  const url = new URL(request.url);
  if (SIGN_IN.test(url.pathname)) return `${url.origin}${url.pathname}?edge-shell`;
  const signedIn = SIGNED_IN.test(request.headers.get("cookie") ?? "");
  if (JOIN.test(url.pathname))
    return signedIn
      ? `${url.origin}${url.pathname}?edge-member`
      : `${url.origin}${url.pathname}?edge-guest`;
  // Without a session the proxy must answer (redirect to sign-in): no copy.
  if (MEMBER_AREA.test(url.pathname) && signedIn) return `${url.origin}${url.pathname}?edge-me`;
  return null;
}

/**
 * Cache key of a data-centre copy: the URL plus the build id. A copy stored by the previous
 * version referenced that version's hashed JS/CSS files, which the new version doesn't serve —
 * for up to EDGE_TTL after a release the page loaded without styles and scripts (ChunkLoadError).
 */
export function edgeKey(url: string, buildId = process.env.OPEN_NEXT_BUILD_ID ?? ""): string {
  if (!buildId) return url;
  return `${url}${url.includes("?") ? "&" : "?"}edge-build=${encodeURIComponent(buildId)}`;
}

/** Every data-centre copy key of a page URL (the page itself and its shell copies). */
export function edgeCopyKeys(url: string): string[] {
  const { pathname } = new URL(url);
  const keys = SIGN_IN.test(pathname)
    ? [url, `${url}?edge-shell`]
    : JOIN.test(pathname)
      ? [url, `${url}?edge-guest`, `${url}?edge-member`]
      : MEMBER_AREA.test(pathname)
        ? [url, `${url}?edge-me`]
        : [url];
  return keys.map((k) => edgeKey(k));
}

/** Which /join view a shell key stands for (the proxy marks its rewrites with `x-join-view`). */
function joinViewOfKey(key: string) {
  return key.endsWith("?edge-member") ? "member" : key.endsWith("?edge-guest") ? "guest" : null;
}

/**
 * A copy of a sign-in / /join response, or null (not cached HTML, cookies, errors, or a /join
 * view other than the key's — e.g. the guest view for an expired session must never be stored
 * as the signed-in copy).
 */
export function toShellCopy(response: Response, ttl: number, key = ""): Response | null {
  if (response.status !== 200 || response.headers.has("set-cookie")) return null;
  const view = joinViewOfKey(key);
  if (view && response.headers.get("x-join-view") !== view) return null;
  if (!(response.headers.get("content-type") ?? "").startsWith("text/html")) return null;
  // Only pages served from the ISR cache: a per-request render must never be shared.
  if (response.headers.get("x-opennext-cache") !== "HIT") return null;
  return toFileCopy(response, ttl);
}

/** A copy to store, or null when the response must not be shared (not an ISR page, cookies…). */
export function toEdgeCopy(response: Response, ttl: number): Response | null {
  if (!(response.headers.get("content-type") ?? "").startsWith("text/html")) return null;
  return toCachedCopy(response, ttl);
}

function toCachedCopy(response: Response, ttl: number): Response | null {
  // Only fresh pages: a STALE one is being re-rendered right now and must not be kept for
  // EDGE_TTL after the fresh version exists.
  const state = response.headers.get("x-opennext-cache");
  if (response.status !== 200 || state !== "HIT" || response.headers.has("set-cookie")) return null;
  const copy = new Response(response.clone().body, response);
  copy.headers.set(ORIGINAL_CACHE_CONTROL, response.headers.get("cache-control") ?? "");
  copy.headers.set("cache-control", `public, max-age=${ttl}`);
  copy.headers.delete("vary");
  return copy;
}

/**
 * Crawler files built from D1 on every request (`force-dynamic`: 45–80 ms of CPU each in
 * production, far over the Free plan's 10 ms). The data-centre copy serves them for FILE_TTL.
 * Not ISR on purpose: a build-time prerender would bake the local database into production.
 */
export const FILE_TTL = 600;
const CRAWLER_FILES = new Set(["/sitemap.xml", "/robots.txt"]);
/**
 * The search index (app/[locale]/search/index.json), built from D1 like the crawler files but
 * kept only EDGE_TTL, as long as a page copy (admin edits drop it in their data centre at once).
 */
const SEARCH_INDEX = new Set(["/search-index.json", "/en/search-index.json"]);

export function fileCacheable(request: Request) {
  if (request.method !== "GET") return false;
  if (request.headers.has("cloudflare-workers-version-overrides")) return false;
  const url = new URL(request.url);
  return (CRAWLER_FILES.has(url.pathname) || SEARCH_INDEX.has(url.pathname)) && url.search === "";
}

/** How long a file copy is served. */
export function fileTtl(pathname: string) {
  return SEARCH_INDEX.has(pathname) ? EDGE_TTL : FILE_TTL;
}

/** A copy of a crawler file to store, or null (errors, cookies). */
export function toFileCopy(response: Response, ttl: number): Response | null {
  if (response.status !== 200 || response.headers.has("set-cookie")) return null;
  const copy = new Response(response.clone().body, response);
  copy.headers.set(ORIGINAL_CACHE_CONTROL, response.headers.get("cache-control") ?? "");
  copy.headers.set("cache-control", `public, max-age=${ttl}`);
  copy.headers.delete("vary");
  return copy;
}

/** The stored copy as sent to the browser (original Cache-Control restored). */
export function fromEdgeCopy(hit: Response): Response {
  const out = new Response(hit.body, hit);
  out.headers.set("cache-control", hit.headers.get(ORIGINAL_CACHE_CONTROL) || "private, no-cache");
  out.headers.delete(ORIGINAL_CACHE_CONTROL);
  out.headers.set("x-edge-cache", "HIT");
  return out;
}
