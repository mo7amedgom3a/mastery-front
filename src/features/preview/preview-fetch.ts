"use client";

import { PREVIEW_TOKEN_HEADER, parsePreviewToken } from "./preview-token";

/**
 * `fetch` for the `/api/preview/*` routes from inside a `/preview/*` page: forwards the page's
 * `?token=` as `x-preview-token` (a header, so it stays out of access logs) and never caches. Without a
 * token (the expert studio) the visitor's own session cookies are the access.
 */
export function previewFetch(path: string): Promise<Response> {
  const token = parsePreviewToken(new URLSearchParams(window.location.search).get("token"));
  return fetch(path, {
    cache: "no-store",
    credentials: "same-origin",
    headers: token ? { [PREVIEW_TOKEN_HEADER]: token } : {},
  });
}
