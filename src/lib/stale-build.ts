/**
 * Version skew between an open tab and the live deployment.
 *
 * Cloudflare Workers serves only the current build's static assets. A tab opened before a deploy
 * still holds the old build's chunk map, so its next client-side navigation asks for JS/CSS chunks
 * that no longer exist (ChunkLoadError) or calls a Server Action id the new build does not know.
 * The page then lands on the error boundary, and "retry" cannot help: the files are gone. The fix
 * is a full page load, which picks up the new build.
 */

/** Baked in at build time (next.config.ts `env`); differs on every deploy. */
export const CLIENT_BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID ?? "";

const STALE_PATTERNS = [
  /ChunkLoadError/i,
  /Loading (CSS )?chunk [\w-]+ failed/i,
  /Failed to load chunk/i,
  /Failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /Importing a module script failed/i,
  /Failed to find Server Action/i,
];

/** True when the error comes from the tab running an older build than the server. */
export function isStaleBuildError(error: unknown): boolean {
  if (!error) return false;
  const name = typeof error === "object" && "name" in error ? String((error as { name: unknown }).name) : "";
  const message =
    typeof error === "string"
      ? error
      : typeof error === "object" && "message" in error
        ? String((error as { message: unknown }).message)
        : "";
  const text = `${name} ${message}`;
  return STALE_PATTERNS.some((pattern) => pattern.test(text));
}

const RELOAD_KEY = "ma:stale-build-reload";
/** A second stale error within this window means the reload did not help: stop, show the error. */
const RELOAD_GUARD_MS = 15_000;

/**
 * Full page load of `href` (default: the current URL), at most once per guard window so a real
 * missing asset cannot loop the tab. Returns false when the guard blocked it.
 */
export function hardNavigate(href?: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < RELOAD_GUARD_MS) return false;
    window.sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // Storage blocked (private mode, quotas): reload anyway, the browser still breaks loops by user action.
  }
  if (href) window.location.assign(href);
  else window.location.reload();
  return true;
}
