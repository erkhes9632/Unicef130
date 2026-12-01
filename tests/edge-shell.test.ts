import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";
import { edgeCopyKeys, edgeKey, shellCopyKey, toShellCopy } from "@/lib/edge-cache";

const req = (path: string, headers: Record<string, string> = {}, method = "GET") =>
  new Request(`https://example.org${path}`, { method, headers });

describe("sign-in / guest join data-centre copies", () => {
  test("sign-in: one copy for every query (redirect_url is read in the browser)", () => {
    expect(shellCopyKey(req("/sign-in"))).toBe("https://example.org/sign-in?edge-shell");
    expect(shellCopyKey(req("/en/sign-in?redirect_url=%2Fnews"))).toBe(
      "https://example.org/en/sign-in?edge-shell",
    );
    // Clerk's own steps (/sign-in/factor-one…) and handshakes always reach the app.
    expect(shellCopyKey(req("/sign-in/factor-one"))).toBeNull();
    expect(shellCopyKey(req("/sign-in?__clerk_handshake=x"))).toBeNull();
  });

  test("join: the visitor copy without a session, a separate signed-in copy with one", () => {
    expect(shellCopyKey(req("/join"))).toBe("https://example.org/join?edge-guest");
    expect(shellCopyKey(req("/en/join", { cookie: "__client_uat=0" }))).toBe(
      "https://example.org/en/join?edge-guest",
    );
    // Signed in: never the visitor copy (the account's data is loaded in the browser).
    for (const cookie of [
      "__client_uat=1733000000",
      "a=1; __client_uat_Xy12=1733000000",
      "__session=eyJ",
    ])
      expect(shellCopyKey(req("/join", { cookie }))).toBe("https://example.org/join?edge-member");
  });

  test("member area: one copy per page for signed-in visitors, none without a session", () => {
    const cookie = "__client_uat=1733000000";
    expect(shellCopyKey(req("/me", { cookie }))).toBe("https://example.org/me?edge-me");
    expect(shellCopyKey(req("/en/me/profile", { cookie }))).toBe(
      "https://example.org/en/me/profile?edge-me",
    );
    expect(shellCopyKey(req("/me/certificate?year=2025-2026", { cookie }))).toBe(
      "https://example.org/me/certificate?edge-me",
    );
    // No session: the proxy answers (redirect to sign-in).
    expect(shellCopyKey(req("/me"))).toBeNull();
    expect(shellCopyKey(req("/me/profile", { cookie: "__client_uat=0" }))).toBeNull();
    // Other member paths, RSC and writes always reach the app.
    expect(shellCopyKey(req("/me/other", { cookie }))).toBeNull();
    expect(shellCopyKey(req("/me", { cookie, rsc: "1" }))).toBeNull();
    expect(shellCopyKey(req("/me", { cookie }, "POST"))).toBeNull();
    expect(edgeCopyKeys("https://example.org/me")).toContain("https://example.org/me?edge-me");
  });

  test("join: a copy is only stored for the view its key stands for", () => {
    const html = (view?: string) =>
      new Response("<html>", {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "x-opennext-cache": "HIT",
          ...(view ? { "x-join-view": view } : {}),
        },
      });
    const member = "https://example.org/join?edge-member";
    const guest = "https://example.org/join?edge-guest";
    expect(toShellCopy(html("member"), 60, member)).not.toBeNull();
    // An expired session got the visitor view: never stored as the signed-in copy.
    expect(toShellCopy(html("guest"), 60, member)).toBeNull();
    expect(toShellCopy(html(), 60, member)).toBeNull();
    expect(toShellCopy(html("guest"), 60, guest)).not.toBeNull();
    expect(toShellCopy(html("member"), 60, guest)).toBeNull();
    const proxy = readFileSync("src/proxy.ts", "utf8");
    expect(proxy).toContain('joinRewrite(request, join[1], "member")');
    expect(proxy).toContain('"/api/join/:path*"');
  });

  test("never for writes, RSC requests or pinned versions", () => {
    expect(shellCopyKey(req("/join", {}, "POST"))).toBeNull();
    expect(shellCopyKey(req("/sign-in", { rsc: "1" }))).toBeNull();
    expect(shellCopyKey(req("/join", { "next-action": "abc" }))).toBeNull();
    expect(
      shellCopyKey(req("/sign-in", { "cloudflare-workers-version-overrides": "x" })),
    ).toBeNull();
    expect(shellCopyKey(req("/me"))).toBeNull();
    expect(shellCopyKey(req("/admin"))).toBeNull();
  });

  test("only cached HTML without cookies is copied", () => {
    const html = (headers: Record<string, string>, status = 200) =>
      new Response("<html>", {
        status,
        headers: { "content-type": "text/html; charset=utf-8", ...headers },
      });
    expect(toShellCopy(html({ "x-opennext-cache": "HIT" }), 60)).not.toBeNull();
    expect(toShellCopy(html({}), 60)).toBeNull();
    expect(toShellCopy(html({ "x-opennext-cache": "STALE" }), 60)).toBeNull();
    expect(toShellCopy(html({ "x-opennext-cache": "HIT", "set-cookie": "a=1" }), 60)).toBeNull();
    expect(toShellCopy(html({ "x-opennext-cache": "HIT" }, 500), 60)).toBeNull();
    const copy = toShellCopy(
      html({ "x-opennext-cache": "HIT", "content-security-policy": "default-src 'self'" }),
      60,
    )!;
    // The proxy's CSP (allows Clerk) travels with the copy.
    expect(copy.headers.get("content-security-policy")).toBe("default-src 'self'");
  });

  test("copies are per build (old HTML points at files the new version doesn't have)", () => {
    expect(edgeKey("https://example.org/news", "b1")).toBe(
      "https://example.org/news?edge-build=b1",
    );
    expect(edgeKey("https://example.org/join?edge-guest", "b1")).toBe(
      "https://example.org/join?edge-guest&edge-build=b1",
    );
    expect(edgeKey("https://example.org/news", "b1")).not.toBe(
      edgeKey("https://example.org/news", "b2"),
    );
  });

  test("a refresh of /join or /sign-in drops their shell copies too", () => {
    delete process.env.OPEN_NEXT_BUILD_ID;
    expect(edgeCopyKeys("https://example.org/join")).toEqual([
      "https://example.org/join",
      "https://example.org/join?edge-guest",
      "https://example.org/join?edge-member",
    ]);
    expect(edgeCopyKeys("https://example.org/en/sign-in")).toContain(
      "https://example.org/en/sign-in?edge-shell",
    );
    expect(edgeCopyKeys("https://example.org/news")).toEqual(["https://example.org/news"]);
  });
});
