import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { requestSessionToken } from "@/lib/auth/request-session";
import { readSessionToken, SESSION_COOKIE } from "@/lib/session-token";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/icons") ||
    pathname === "/app" ||
    pathname.startsWith("/app/") ||
    pathname === "/sw.js" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/robots.txt" ||
    pathname === "/favicon.ico" ||
    pathname === "/login" ||
    pathname === "/api/auth/login" ||
    pathname === "/api/health" ||
    pathname === "/api/cron/prompts" ||
    pathname === "/api/cron/weekly" ||
    pathname === "/api/cron/end-of-day" ||
    pathname.startsWith("/api/public/media/") ||
    pathname.startsWith("/api/public/compare/") ||
    pathname.startsWith("/compare/") ||
    pathname === "/api/social/instagram/callback" ||
    pathname === "/api/social/tiktok/callback" ||
    pathname === "/api/social/facebook/callback"
  ) {
    return NextResponse.next();
  }

  const token = requestSessionToken(request) ?? request.cookies.get(SESSION_COOKIE)?.value ?? null;
  const session = token ? await readSessionToken(token) : null;
  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    const response = NextResponse.redirect(url);
    response.cookies.delete(SESSION_COOKIE);
    return response;
  }

  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    if (session.role !== "manager") {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Managers only." }, { status: 403 });
      }
      const url = request.nextUrl.clone();
      url.pathname = "/today";
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
