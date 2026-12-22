import "server-only";

import type { NextRequest, NextResponse } from "next/server";

/**
 * The LMS session cookie. The LMS (lms.emasteryacademy.com, course player only) builds its session
 * from the legacy API's `refreshToken` cookie on the parent domain it shares with this site. Name,
 * domain and path match what the legacy API itself sets, or the browser keeps two cookies.
 *
 * SameSite=Lax, not None (SEC-17): every party that needs the cookie is on the same site
 * (emasteryacademy.com): this storefront, the LMS player (lms.), the legacy API it refreshes against
 * with credentialed XHR (v1.) and the backend proxy. Same-site requests carry Lax cookies, including
 * XHR/POST and same-site iframes, so only cross-site requests (another site's POST or iframe) lose
 * it, which is the point. SameSite does not split cookies: the legacy API's own rotation overwrites
 * this one in place (it still sets None there; that is the legacy API's to change).
 */
export const LMS_REFRESH_COOKIE = "refreshToken";
const LMS_COOKIE_DOMAIN = process.env.LMS_COOKIE_DOMAIN ?? ".emasteryacademy.com";
const LMS_BASE_URL = (process.env.LMS_BASE_URL ?? "https://lms.emasteryacademy.com").replace(/\/$/, "");
/** Set and cleared with the same attributes, so a clear always hits the cookie that was set. */
const LMS_REFRESH_ATTRIBUTES = {
  domain: LMS_COOKIE_DOMAIN,
  path: "/",
  httpOnly: true,
  secure: true,
  sameSite: "lax",
} as const;

/** The host this request was made to, as the visitor saw it. */
function publicHost(request: NextRequest): string {
  return (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(":")[0];
}

/** Whether this site runs under the LMS's parent domain: only then can the cookie reach the LMS. */
export function onSharedDomain(request: NextRequest): boolean {
  const host = publicHost(request);
  const parent = LMS_COOKIE_DOMAIN.replace(/^\./, "");
  return host === parent || host.endsWith(`.${parent}`);
}

/** The browser's current LMS refresh token, forwarded server to server only (never logged). */
export function browserLmsRefreshToken(request: NextRequest): string | null {
  return request.cookies.get(LMS_REFRESH_COOKIE)?.value || null;
}

export function setLmsCookie(response: NextResponse, token: string, expiresAt?: string | null): void {
  response.cookies.set(LMS_REFRESH_COOKIE, token, {
    ...LMS_REFRESH_ATTRIBUTES,
    expires: expiresAt ? new Date(expiresAt) : undefined,
  });
}

/** The CloudFront signed cookies that open the LMS's lesson files (PDFs, attachments). */
const LMS_FILE_COOKIES = new Set(["CloudFront-Policy", "CloudFront-Key-Pair-Id", "CloudFront-Signature"]);
const FILE_COOKIE_VALUE = /^[A-Za-z0-9_~=-]{1,4096}$/;

/**
 * Sets the LMS's file cookies as its own sign-in does: parent domain, path /, readable by its script
 * (it deletes and rewrites them when a course is picked inside the LMS), ending with the browser
 * session. A launch deep-links into the course, so without them its PDFs never load.
 */
export function setLmsFileCookies(response: NextResponse, cookies: Record<string, string> | null | undefined): void {
  for (const [name, value] of Object.entries(cookies ?? {})) {
    if (!LMS_FILE_COOKIES.has(name) || !FILE_COOKIE_VALUE.test(value)) continue;
    response.cookies.set(name, value, { domain: LMS_COOKIE_DOMAIN, path: "/", secure: true, sameSite: "lax" });
  }
}

/** Removes the shared cookie; only a `Set-Cookie` with the same domain and path does. */
export function clearLmsCookie(response: NextResponse): void {
  response.cookies.set(LMS_REFRESH_COOKIE, "", { ...LMS_REFRESH_ATTRIBUTES, maxAge: 0 });
}

/**
 * The LMS page that drops the LMS session kept in its own localStorage (its JWT stays usable for
 * up to an hour otherwise), then returns to this site. Only on the shared domain, where the LMS
 * could have been opened at all.
 */
export function lmsLogoutUrl(request: NextRequest): string | null {
  if (!onSharedDomain(request)) return null;
  const back = `https://${publicHost(request)}/`;
  return `${LMS_BASE_URL}/__logout?to=${encodeURIComponent(back)}`;
}
