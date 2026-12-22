/**
 * The one link check for author-supplied URLs (markdown, Course Studio and expert pages) (SEC-55).
 * Allowed: a path on this site, `https:` and `mailto:`. Everything else is refused, including
 * `javascript:`, `data:`, `http:`, protocol-relative `//host` and `/\host` (browsers read a
 * backslash as a slash, so `/\evil.example` leaves the site). Parsing uses the URL parser the
 * browser uses, against a fixed base, so server and browser agree.
 */
const BASE = "https://same-origin.invalid";
const BASE_ORIGIN = new URL(BASE).origin;
// Backslashes and control characters (which browsers strip) are never part of a link we keep.
const UNSAFE_CHARACTERS = /[\\\u0000-\u001f\u007f]/;

/** The trimmed URL when it is safe to link or load, else null. */
export function safeHref(href: unknown): string | null {
  if (typeof href !== "string") return null;
  const value = href.trim();
  if (!value || value.length > 4096 || UNSAFE_CHARACTERS.test(value)) return null;
  // Protocol-relative: another host, over http on an http page.
  if (value.startsWith("//")) return null;
  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return null;
  }
  if (url.origin === BASE_ORIGIN) {
    // Same origin only when it was written as a path (`/x`, `#x`, `?x`), not as a full URL to the base.
    return value.startsWith("/") || value.startsWith("#") || value.startsWith("?") ? value : null;
  }
  // Written out as `https://host…`, as the browser will read it (not `https:host` or `https:///host`).
  if (url.protocol === "https:" && /^https:\/\/[^/]/i.test(value) && !url.username && !url.password) return value;
  if (url.protocol === "mailto:") return value;
  return null;
}

/** A path on this site (`/x`); never another host. */
export function safeSitePath(href: unknown): string | null {
  const value = safeHref(href);
  return value?.startsWith("/") ? value : null;
}
