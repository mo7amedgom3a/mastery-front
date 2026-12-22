import "server-only";

import { notFound } from "next/navigation";
import { NextResponse } from "next/server";

import { PREVIEW_TOKEN_HEADER, parsePreviewToken } from "./preview-token";

/** For a `/preview/*` page: the `?token=` the admin opened it with, or a 404 for everyone else. */
export async function requirePreviewToken(searchParams: Promise<Record<string, string | string[] | undefined>>): Promise<string> {
  const token = parsePreviewToken((await searchParams).token);
  if (!token) notFound();
  return token;
}

/** For an `/api/preview/*` route: the token the preview page forwards in `x-preview-token`. */
export function previewTokenOf(request: Request): string | null {
  return parsePreviewToken(request.headers.get(PREVIEW_TOKEN_HEADER));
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
