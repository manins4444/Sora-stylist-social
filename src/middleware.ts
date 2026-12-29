import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { requestSessionToken } from "@/lib/auth/request-session";
import { corsHeaders } from "@/lib/http";
import { readSessionToken, SESSION_COOKIE } from "@/lib/session-token";

function applyCors(request: NextRequest, response: NextResponse): NextResponse {
  if (!request.nextUrl.pathname.startsWith("/api/")) return response;
  for (const [key, value] of Object.entries(corsHeaders(request))) {
    response.headers.set(key, value);
  }
  return response;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (request.method === "OPTIONS" && pathname.startsWith("/api/")) {
    return applyCors(request, new NextResponse(null, { status: 204 }));
  }
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/icons") ||
    pathname === "/sw.js" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/robots.txt" ||
    pathname === "/favicon.ico" ||
    pathname === "/login" ||
    pathname === "/api/auth/login" ||
    pathname === "/api/health" ||
    pathname === "/api/cron/prompts"
  ) {
    return applyCors(request, NextResponse.next());
  }

  const token = requestSessionToken(request) ?? request.cookies.get(SESSION_COOKIE)?.value ?? null;
  const session = token ? await readSessionToken(token) : null;
  if (!session) {
    if (pathname.startsWith("/api/")) {
      return applyCors(request, NextResponse.json({ error: "Sign in required." }, { status: 401 }));
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    const response = NextResponse.redirect(url);
    response.cookies.delete(SESSION_COOKIE);
    return response;
  }

  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    if (session.role !== "manager") {
      if (pathname.startsWith("/api/")) {
        return applyCors(request, NextResponse.json({ error: "Managers only." }, { status: 403 }));
      }
      const url = request.nextUrl.clone();
      url.pathname = "/today";
      return NextResponse.redirect(url);
    }
  }

  return applyCors(request, NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
