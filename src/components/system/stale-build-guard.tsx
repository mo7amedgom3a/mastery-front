"use client";

import { useEffect } from "react";

import { CLIENT_BUILD_ID, hardNavigate, isStaleBuildError } from "@/lib/stale-build";

/** Don't ask the server more often than this, however often the tab is refocused. */
const CHECK_INTERVAL_MS = 5 * 60_000;

/**
 * Keeps long-open tabs working across deploys (see src/lib/stale-build.ts).
 *
 * 1. When the tab comes back into view, it asks /api/version whether a newer build is live. If so,
 *    the next internal link click is a full page load instead of a client-side navigation, so the
 *    visitor gets the new build without ever seeing an error.
 * 2. As a fallback, a chunk-load failure anywhere in the tab reloads the page once.
 */
export function StaleBuildGuard() {
  useEffect(() => {
    if (!CLIENT_BUILD_ID) return;

    let stale = false;
    let lastCheck = Date.now();
    let checking = false;

    async function check() {
      if (stale || checking || Date.now() - lastCheck < CHECK_INTERVAL_MS) return;
      checking = true;
      lastCheck = Date.now();
      try {
        const response = await fetch("/api/version", { cache: "no-store" });
        if (!response.ok) return;
        const { buildId } = (await response.json()) as { buildId?: string };
        if (buildId && buildId !== CLIENT_BUILD_ID) stale = true;
      } catch {
        // Offline or the request failed: try again on the next focus.
      } finally {
        checking = false;
      }
    }

    function onVisible() {
      if (document.visibilityState === "visible") void check();
    }

    function onClick(event: MouseEvent) {
      if (!stale || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // Same-page hash links need no new code.
      if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) return;
      event.preventDefault();
      event.stopPropagation();
      window.location.assign(url.href);
    }

    function onError(event: ErrorEvent) {
      if (isStaleBuildError(event.error ?? event.message)) hardNavigate();
    }

    function onRejection(event: PromiseRejectionEvent) {
      if (isStaleBuildError(event.reason)) hardNavigate();
    }

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    // Capture phase, so it runs before Next's <Link> handler starts a client-side navigation.
    document.addEventListener("click", onClick, true);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
