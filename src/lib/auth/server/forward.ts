import "server-only";

import type { NextRequest } from "next/server";

import type { ApiRequestOptions } from "@/lib/api/client";

/** Same shape the browser generates (see `lib/customer-tracking`). */
const FINGERPRINT_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;
/** An IPv4 or IPv6 address as Cloudflare writes it; anything else is not sent. */
const IP_PATTERN = /^[0-9A-Fa-f:.]{2,45}$/;
/** The legacy sign-in calls behind the backend may take up to 30s. */
const BACKEND_TIMEOUT_MS = 35_000;

/**
 * Headers for a backend call made on a visitor's behalf. The backend limits and audits requests
 * per client, and would otherwise see every visitor as this server.
 */
export function backendHeaders(request: NextRequest, accessToken?: string | null): Headers {
  const headers = new Headers();
  for (const name of ["x-forwarded-for", "user-agent", "accept-language"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const fingerprint = request.headers.get("x-client-fingerprint");
  if (fingerprint && FINGERPRINT_PATTERN.test(fingerprint)) headers.set("X-Client-Fingerprint", fingerprint);
  // Practice labs identify a signed-out learner by this id (16–64 url-safe characters).
  const anonymousLabId = request.headers.get("x-lab-anonymous-id");
  if (anonymousLabId && /^[A-Za-z0-9_-]{16,64}$/.test(anonymousLabId)) headers.set("X-Lab-Anonymous-Id", anonymousLabId);
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  // The backend sees this server's Cloudflare address, shared by many visitors, so one busy visitor used to exhaust
  // everyone's rate limit. With the storefront key it believes the visitor's own address instead (set by Cloudflare,
  // a visitor can't forge it) and limits each visitor on their own.
  const key = process.env.STOREFRONT_BUILD_KEY;
  const clientIp = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-real-ip");
  if (key && clientIp && IP_PATTERN.test(clientIp)) {
    headers.set("X-Storefront-Key", key);
    headers.set("X-Storefront-Client-IP", clientIp);
  }
  return headers;
}

/** Options for the `lib/api/auth` functions when a route handler calls them. */
export function backendOptions(request: NextRequest, accessToken?: string | null): Omit<ApiRequestOptions, "body" | "credentials"> {
  return {
    headers: backendHeaders(request, accessToken),
    cache: "no-store",
    signal: AbortSignal.timeout(BACKEND_TIMEOUT_MS),
  };
}
