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

  test("join: only for visitors without a session", () => {
    expect(shellCopyKey(req("/join"))).toBe("https://example.org/join?edge-guest");
    expect(shellCopyKey(req("/en/join", { cookie: "__client_uat=0" }))).toBe(
      "https://example.org/en/join?edge-guest",
    );
    expect(shellCopyKey(req("/join", { cookie: "__client_uat=1733000000" }))).toBeNull();
    expect(shellCopyKey(req("/join", { cookie: "a=1; __client_uat_Xy12=1733000000" }))).toBeNull();
    expect(shellCopyKey(req("/join", { cookie: "__session=eyJ" }))).toBeNull();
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
    ]);
    expect(edgeCopyKeys("https://example.org/en/sign-in")).toContain(
      "https://example.org/en/sign-in?edge-shell",
    );
    expect(edgeCopyKeys("https://example.org/news")).toEqual(["https://example.org/news"]);
  });
});
