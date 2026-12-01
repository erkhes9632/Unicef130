import { NextResponse, type NextRequest } from "next/server";
import { routing, type Locale } from "@/i18n/routing";
import { loadJoinPersonal } from "@/lib/recruitment/join-personal";

/**
 * The signed-in account's part of /join (the page itself is cached HTML, the same for everyone;
 * components/join/join-screen.tsx picks what to show from this). Per account: never cached.
 */
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const param = request.nextUrl.searchParams.get("locale");
  const locale: Locale = (routing.locales as readonly string[]).includes(param ?? "")
    ? (param as Locale)
    : routing.defaultLocale;
  return NextResponse.json(await loadJoinPersonal(locale), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
