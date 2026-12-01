import { NextResponse, type NextRequest } from "next/server";
import { routing, type Locale } from "@/i18n/routing";
import { loadMeState } from "@/lib/members/me-state";

/**
 * The signed-in person's own data for /me, /me/profile and /me/certificate (those pages are
 * cached HTML, the same for everyone; components/me/me-screen.tsx draws them from this).
 * Per account: never cached.
 */
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const param = request.nextUrl.searchParams.get("locale");
  const locale: Locale = (routing.locales as readonly string[]).includes(param ?? "")
    ? (param as Locale)
    : routing.defaultLocale;
  return NextResponse.json(await loadMeState(locale), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
