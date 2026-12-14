import { NextResponse, type NextRequest } from "next/server";

import { safeNextPath } from "@/features/auth/model/next-path";
import { EXPERT_SESSION_COOKIE, SESSION_COOKIE } from "@/lib/auth/cookie-names";

const AUTH_PAGES = new Set(["/login", "/register"]);
/** The expert portal's own sign-in page: open to everyone. */
const EXPERT_PUBLIC = new Set(["/expert/login"]);
/** Password pages from before the sign-in became an emailed code; links in old emails land here. */
const EXPERT_PASSWORD_PAGES = new Set(["/expert/forgot-password", "/expert/reset-password", "/expert/change-password"]);

/**
 * Kept as `middleware.ts` (Edge runtime) rather than Next 16's `proxy.ts` (Node runtime only): the
 * Cloudflare Workers deployment (OpenNext) supports Edge middleware, while Node middleware there is
 * experimental. The logic only reads a cookie, so it needs nothing from Node.
 *
 * Routing by whether a session may exist: account pages send a guest to sign in, and the auth
 * pages send a signed-in visitor on. It only looks at a cookie's presence, which says nothing
 * about the session being valid: the backend checks the token on every call that needs one.
 */
export function middleware(request: NextRequest) {
  const hasSession = request.cookies.has(SESSION_COOKIE);
  const { pathname, search, searchParams } = request.nextUrl;

  // The expert dashboard takes an expert session, or a customer session linked to a consultant
  // (the older sign-in); guests go to the expert sign-in page.
  if (pathname === "/expert" || pathname.startsWith("/expert/")) {
    if (EXPERT_PASSWORD_PAGES.has(pathname)) return NextResponse.redirect(new URL("/expert/login", request.url));
    if (EXPERT_PUBLIC.has(pathname)) return NextResponse.next();
    if (hasSession || request.cookies.has(EXPERT_SESSION_COOKIE)) return NextResponse.next();
    const expertLogin = new URL("/expert/login", request.url);
    expertLogin.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(expertLogin);
  }

  if (AUTH_PAGES.has(pathname)) {
    if (!hasSession) return NextResponse.next();
    return NextResponse.redirect(new URL(safeNextPath(searchParams.get("next") ?? undefined), request.url));
  }

  if (hasSession) return NextResponse.next();

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  // `/expert` and `/marketer` are dashboards; the public pages live under `/experts` and `/marketers`.
  matcher: ["/students/:path*", "/expert", "/expert/:path*", "/marketer", "/marketer/:path*", "/login", "/register"],
};
