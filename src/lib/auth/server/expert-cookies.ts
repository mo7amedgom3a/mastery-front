import "server-only";

import type { NextResponse } from "next/server";

import { isAuthCookieSecure } from "@/config/env";
import type { ExpertTokenResponse } from "@/lib/api/expert-auth";
import {
  EXPERT_ACCESS_COOKIE,
  EXPERT_AUTH_API_PATH,
  EXPERT_REFRESH_COOKIE,
  EXPERT_SESSION_COOKIE,
} from "@/lib/auth/cookie-names";

function secondsUntil(iso: string, fallback: number): number {
  const seconds = Math.floor((Date.parse(iso) - Date.now()) / 1000);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : fallback;
}

/** The expert session as cookies JavaScript can't read, like the customer session (`cookies.ts`). */
export function setExpertCookies(response: NextResponse, tokens: ExpertTokenResponse): void {
  const secure = isAuthCookieSecure();
  const refreshMaxAge = secondsUntil(tokens.refresh_expires_at, 14 * 24 * 3600);
  response.cookies.set(EXPERT_ACCESS_COOKIE, tokens.access_token, {
    httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: tokens.expires_in,
  });
  response.cookies.set(EXPERT_REFRESH_COOKIE, tokens.refresh_token, {
    httpOnly: true, secure, sameSite: "strict", path: EXPERT_AUTH_API_PATH, maxAge: refreshMaxAge,
  });
  response.cookies.set(EXPERT_SESSION_COOKIE, "1", {
    httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: refreshMaxAge,
  });
}

export function clearExpertCookies(response: NextResponse): void {
  const secure = isAuthCookieSecure();
  for (const [name, path, sameSite] of [
    [EXPERT_ACCESS_COOKIE, "/", "lax"],
    [EXPERT_REFRESH_COOKIE, EXPERT_AUTH_API_PATH, "strict"],
    [EXPERT_SESSION_COOKIE, "/", "lax"],
  ] as const) {
    response.cookies.set(name, "", { httpOnly: true, secure, sameSite, path, maxAge: 0 });
  }
}
