"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { useAuthStore } from "@/lib/auth/store";

import { useSignInGate } from "./store";

const SignInDialog = dynamic(() => import("./sign-in-dialog"), { ssr: false });

const SPOT_KEY = "ma:sign-in-return-spot";
const SPOT_MAX_AGE_MS = 30 * 60_000;

type Spot = { path: string; y: number; at: number };

function readSpot(): Spot | null {
  try {
    const raw = window.sessionStorage.getItem(SPOT_KEY);
    return raw ? (JSON.parse(raw) as Spot) : null;
  } catch {
    return null;
  }
}

/**
 * Sections load in after the first paint: keep placing the page until it is long enough (up to 3 s), and stop as soon
 * as the visitor scrolls on their own. Runs outside React's effects, so a re-render (the session settling) can't cut
 * it short.
 */
function restoreScroll(y: number) {
  let stopped = false;
  const inputs = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
  const stop = () => {
    stopped = true;
    for (const name of inputs) window.removeEventListener(name, stop);
  };
  for (const name of inputs) window.addEventListener(name, stop, { passive: true });
  const startedAt = Date.now();
  const place = () => {
    if (stopped) return;
    window.scrollTo({ top: y, behavior: "instant" });
    if (Math.abs(window.scrollY - y) > 4 && Date.now() - startedAt < 3000) window.setTimeout(place, 150);
    else stop();
  };
  window.setTimeout(place, 200);
}

/** The `next` a sign-in link carries, as a path on this site, or null. */
function returnPathOf(anchor: HTMLAnchorElement): string | null {
  let url: URL;
  try {
    url = new URL(anchor.href, window.location.href);
  } catch {
    return null;
  }
  if (url.origin !== window.location.origin || !/^\/(login|register)\/?$/.test(url.pathname)) return null;
  const next = url.searchParams.get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : null;
}

/**
 * Mounted once in the root layout.
 * - Shows the in-place sign-in dialog when an action asks for it (`requestSignIn`); the dialog's code loads then.
 * - A sign-in that still goes through the login page (a link with `?next=`) comes back to the same scroll position:
 *   the spot is noted when the link is followed and restored when that page opens signed in.
 */
export function SignInHost() {
  const open = useSignInGate((state) => state.request !== null);
  const signedIn = useAuthStore((state) => state.status === "authenticated");
  const pathname = usePathname();

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const path = returnPathOf(anchor);
      if (!path) return;
      try {
        const spot: Spot = { path, y: Math.round(window.scrollY), at: Date.now() };
        window.sessionStorage.setItem(SPOT_KEY, JSON.stringify(spot));
      } catch {
        // Storage blocked: they come back to the top of the page.
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    const spot = readSpot();
    if (!spot) return;
    const here = `${window.location.pathname}${window.location.search}`;
    if (Date.now() - spot.at > SPOT_MAX_AGE_MS) {
      window.sessionStorage.removeItem(SPOT_KEY);
      return;
    }
    if (spot.path !== here && spot.path !== window.location.pathname) return;
    window.sessionStorage.removeItem(SPOT_KEY);
    if (spot.y > 0 && !window.location.hash) restoreScroll(spot.y);
  }, [signedIn, pathname]);

  return open ? <SignInDialog /> : null;
}
