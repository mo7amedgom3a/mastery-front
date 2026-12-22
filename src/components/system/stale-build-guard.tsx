"use client";

import { useEffect } from "react";

import { CLIENT_BUILD_ID, hardNavigate, isStaleBuildError } from "@/lib/stale-build";

/** While a tab stays in view, ask the server this often. */
const CHECK_INTERVAL_MS = 2 * 60_000;
/** Coming back to the tab (phones: switching apps, unlocking) asks again, but not more often than this. */
const RETURN_CHECK_GAP_MS = 15_000;
/** A visible tab reloads itself only after the visitor has done nothing for this long. */
const IDLE_BEFORE_RELOAD_MS = 15_000;

/** At most one automatic reload per tab in this window, should /api/version and the HTML ever disagree. */
const AUTO_RELOAD_KEY = "ma:stale-build-auto-reload";
const AUTO_RELOAD_GUARD_MS = 10 * 60_000;

function autoReload(): void {
  try {
    const last = Number(window.sessionStorage.getItem(AUTO_RELOAD_KEY) || 0);
    if (Date.now() - last < AUTO_RELOAD_GUARD_MS) return;
    window.sessionStorage.setItem(AUTO_RELOAD_KEY, String(Date.now()));
  } catch {
    return; // No storage: rely on the link-click path instead of risking repeated reloads.
  }
  hardNavigate();
}

/** Pages where a reload could cost the visitor something (a payment in progress). */
const NEVER_AUTO_RELOAD = [/^\/checkout/, /^\/cart/];

/**
 * True when reloading now loses nothing: no dialog open, no field focused or typed into, not on a
 * checkout page. A dialog covers the buy-now / payment window and every confirmation.
 */
function safeToReload(): boolean {
  if (NEVER_AUTO_RELOAD.some((pattern) => pattern.test(window.location.pathname))) return false;
  if (document.querySelector("dialog[open], [aria-modal='true'], [role='dialog']")) return false;
  const active = document.activeElement;
  if (active instanceof HTMLElement && (active.isContentEditable || active.matches("input, textarea, select"))) return false;
  for (const field of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea")) {
    if (field.value && field.value !== field.defaultValue) return false;
  }
  return true;
}

/**
 * Keeps long-open tabs working across deploys (see src/lib/stale-build.ts).
 *
 * 1. When the tab comes back into view, it asks /api/version whether a newer build is live. If so,
 *    the next internal link click is a full page load instead of a client-side navigation, so the
 *    visitor gets the new build without ever seeing an error.
 * 2. A stale tab also reloads by itself when that loses nothing: at once while it is in the background,
 *    or once the visitor has been idle for 15 s with no dialog open and no field being edited. A tap on a
 *    button of a stale page reloads it first, so every action runs on the live build. Phones rarely
 *    reload by hand: a page restored from the back/forward cache (`pageshow` persisted) and every return
 *    to the tab check at once.
 * 3. As a fallback, a chunk-load failure anywhere in the tab reloads the page once.
 */
export function StaleBuildGuard() {
  useEffect(() => {
    if (!CLIENT_BUILD_ID) return;

    let stale = false;
    let lastCheck = Date.now();
    let checking = false;
    let lastActivity = Date.now();

    function reloadIfQuiet() {
      if (!stale) return;
      if (document.visibilityState === "hidden") {
        if (safeToReload()) autoReload();
        return;
      }
      if (Date.now() - lastActivity >= IDLE_BEFORE_RELOAD_MS && safeToReload()) autoReload();
    }

    async function check(minGap = CHECK_INTERVAL_MS) {
      if (stale || checking || Date.now() - lastCheck < minGap) return;
      checking = true;
      lastCheck = Date.now();
      try {
        const response = await fetch("/api/version", { cache: "no-store" });
        if (!response.ok) return;
        const { buildId } = (await response.json()) as { buildId?: string };
        if (buildId && buildId !== CLIENT_BUILD_ID) {
          stale = true;
          reloadIfQuiet();
        }
      } catch {
        // Offline or the request failed: try again on the next focus.
      } finally {
        checking = false;
      }
    }

    function onVisible() {
      if (document.visibilityState === "visible") void check(RETURN_CHECK_GAP_MS);
      // Leaving the tab is the quietest moment to swap in the new build.
      else reloadIfQuiet();
    }

    // Mobile Safari/Chrome restore a page from the back/forward cache without reloading it.
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) void check(0);
    }

    function onActivity() {
      lastActivity = Date.now();
    }

    // While the tab stays open in view, keep checking, and reload once the visitor goes idle.
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (stale) reloadIfQuiet();
      else void check();
    }, 30_000);

    function onClick(event: MouseEvent) {
      if (!stale || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as Element | null;
      const anchor = target?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) {
        // A button on a stale page: reload first, so the action runs on the live build (tap again after).
        // Inside an open window, or with something typed on the page, the visitor's work comes first.
        const button = target?.closest?.("button, [role='button']");
        if (!button || button.closest("dialog, [aria-modal='true'], [role='dialog']") || !safeToReload()) return;
        event.preventDefault();
        event.stopPropagation();
        hardNavigate();
        return;
      }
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
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("focus", onVisible);
    // Capture phase, so it runs before Next's <Link> handler starts a client-side navigation.
    document.addEventListener("click", onClick, true);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    for (const type of ["pointerdown", "keydown", "scroll", "touchstart"] as const) {
      window.addEventListener(type, onActivity, { passive: true, capture: true });
    }
    return () => {
      window.clearInterval(timer);
      for (const type of ["pointerdown", "keydown", "scroll", "touchstart"] as const) {
        window.removeEventListener(type, onActivity, { capture: true });
      }
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
