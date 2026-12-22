import "server-only";

import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";

import { ACCESS_COOKIE, EXPERT_ACCESS_COOKIE, EXPERT_SESSION_COOKIE, SESSION_COOKIE } from "@/lib/auth/cookie-names";
import { freshRead } from "@/lib/api/server-cache";

import { PREVIEW_TOKEN_HEADER, parsePreviewToken } from "./preview-token";

/**
 * Who may open a `/preview/*` page (SEC-15):
 * - the admin, with the short-lived `?token=` it got from `POST /admin/preview-tokens`. Only a token
 *   unlocks drafts and hidden items, and the backend checks it (`x-preview-token`);
 * - a signed-in visitor (the expert studio frames these pages on this origin), who gets the live
 *   page only: public data read fresh, or what the framing studio posts. No secret, no drafts.
 * Anyone else gets a 404.
 */
export type PreviewAccess = { token: string } | { token: null };

const SESSION_COOKIES = [ACCESS_COOKIE, EXPERT_ACCESS_COOKIE, SESSION_COOKIE, EXPERT_SESSION_COOKIE];

function hasSession(has: (name: string) => boolean): boolean {
  return SESSION_COOKIES.some((name) => has(name));
}

/** For a `/preview/*` page; `tokenOnly` for pages that read drafts on the server. */
export async function requirePreviewAccess(
  searchParams: Promise<Record<string, string | string[] | undefined>>,
  { tokenOnly = false }: { tokenOnly?: boolean } = {},
): Promise<PreviewAccess> {
  const token = parsePreviewToken((await searchParams).token);
  if (token) return { token };
  if (!tokenOnly) {
    const jar = await cookies();
    if (hasSession((name) => jar.has(name))) return { token: null };
  }
  notFound();
}

/** For an `/api/preview/*` route: the token a preview page forwards in `x-preview-token`, or a signed-in visitor. */
export function previewAccessOf(request: NextRequest): PreviewAccess | null {
  const token = parsePreviewToken(request.headers.get(PREVIEW_TOKEN_HEADER));
  if (token) return { token };
  return hasSession((name) => request.cookies.has(name)) ? { token: null } : null;
}

/** Preview responses are never stored by the browser, Cloudflare or OpenNext. */
export const PREVIEW_NO_STORE = { "Cache-Control": "private, no-store, max-age=0" } as const;

/** The same answer for a missing token and an unknown item, so the route says nothing about either. */
export function previewNotFound() {
  return NextResponse.json({ error: "not found" }, { status: 404, headers: PREVIEW_NO_STORE });
}

/** A generic failure: details go to the server log only (SEC-53). */
export function previewFailed(label: string, error: unknown) {
  console.error(label, error);
  return NextResponse.json({ error: "preview unavailable" }, { status: 500, headers: PREVIEW_NO_STORE });
}

/** The options a backend preview read needs: the token header and no caching. */
export function previewRead(token: string) {
  return { headers: { [PREVIEW_TOKEN_HEADER]: token }, cache: "no-store" as const, context: { requestId: null } };
}

/** A token read when there is a token; otherwise the public data, read fresh (the expert studio). */
export function previewOrFreshRead(access: PreviewAccess, tags: string[]) {
  return access.token ? previewRead(access.token) : freshRead(tags);
}
