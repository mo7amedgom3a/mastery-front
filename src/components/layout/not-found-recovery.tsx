"use client";

import { useEffect } from "react";

/**
 * Detail pages served by incremental static regeneration (ISR). Their 404 is cached like any page, so
 * when one rendered "not found" for a moment (the API briefly answered 404, e.g. around a publish),
 * the first visitor after that copy expires is still shown it while the page re-renders in the
 * background: a reload then shows the real page.
 */
const ISR_DETAIL_PATH = /^\/(?:courses|diplomas|experts|packages|bundles|consultations|live|blog|subscriptions|labs)\/[^/]+/;

/** Milliseconds after the 404 at which the URL is asked again; the background re-render takes ~1-3 s. */
const PROBE_DELAYS_MS = [1200, 3000, 7000];

/** One automatic reload per URL in this window, so a page that keeps flipping can never loop. */
const RELOAD_GUARD_MS = 60_000;
const GUARD_KEY = "ma:not-found-recovery";

function reloadedRecently(href: string): boolean {
  try {
    const entry = JSON.parse(sessionStorage.getItem(GUARD_KEY) ?? "null") as { href: string; at: number } | null;
    return entry?.href === href && Date.now() - entry.at < RELOAD_GUARD_MS;
  } catch {
    return false;
  }
}

function markReload(href: string) {
  try {
    sessionStorage.setItem(GUARD_KEY, JSON.stringify({ href, at: Date.now() }));
  } catch {
    // Storage blocked: the reload still happens; the probes' own limit keeps it to one round.
  }
}

/**
 * Does that reload for the visitor: on an ISR detail path, the same URL is fetched again a few
 * times, and the page reloads once it answers 200. A real 404 keeps answering 404 and nothing happens.
 */
export function NotFoundRecovery() {
  useEffect(() => {
    const { pathname, href } = window.location;
    if (!ISR_DETAIL_PATH.test(pathname) || reloadedRecently(href)) return;

    const controller = new AbortController();
    const timers: number[] = [];
    let done = false;

    const probe = async () => {
      if (done) return;
      try {
        const response = await fetch(href, {
          cache: "no-store",
          redirect: "follow",
          headers: { accept: "text/html" },
          signal: controller.signal,
        });
        if (!done && response.ok) {
          done = true;
          markReload(href);
          window.location.reload();
        }
      } catch {
        // Offline or aborted: the next probe (or the visitor) tries again.
      }
    };

    for (const delay of PROBE_DELAYS_MS) timers.push(window.setTimeout(probe, delay));
    return () => {
      done = true;
      controller.abort();
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, []);

  return null;
}
