/**
 * Admin preview tokens (SEC-15). The admin asks the backend for a short-lived token
 * (`POST /api/v1/admin/preview-tokens {kind, key}`) and opens `/preview/...?token=<token>`. The
 * storefront never decides who may preview: it only passes the token on as `x-preview-token`, and the
 * backend verifies it on every preview read. No shared secret is sent on a visitor's behalf.
 */
export const PREVIEW_TOKEN_HEADER = "x-preview-token";

/** Tokens are opaque to the storefront; this only rejects values that cannot be one. */
const TOKEN_SHAPE = /^[A-Za-z0-9._~+/=-]{16,2048}$/;

/** The token from a query value or header, or null when there is none or it cannot be a token. */
export function parsePreviewToken(value: unknown): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string") return null;
  const token = raw.trim();
  return TOKEN_SHAPE.test(token) ? token : null;
}
