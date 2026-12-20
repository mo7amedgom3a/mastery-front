import type { gsap as GsapType } from "gsap";
import type { ScrollTrigger as ScrollTriggerType } from "gsap/ScrollTrigger";

/**
 * Lazy GSAP for the whole app (first written for the masterclass page, ported from the Sales Academy
 * site's `motion/gsap.ts`): loaded once, registered once, so every section shares one ticker and one
 * refresh cycle, and nothing from GSAP is in the page's first payload. `loadGsapCore()` is GSAP alone
 * for sections that don't scroll-scrub; `loadGsap()` adds ScrollTrigger.
 */
type Loaded = { gsap: typeof GsapType; ScrollTrigger: typeof ScrollTriggerType };

let pending: Promise<Loaded> | null = null;
let corePending: Promise<typeof GsapType> | null = null;
let loadedTrigger: typeof ScrollTriggerType | null = null;
let refreshTimer = 0;

/** Breakpoints shared by every `gsap.matchMedia()` call (kit: 600 · 900 · 1200). */
export const MQ = {
  motionOk: "(prefers-reduced-motion: no-preference)",
  desktop: "(min-width: 1200px) and (prefers-reduced-motion: no-preference)",
  tablet: "(min-width: 900px) and (prefers-reduced-motion: no-preference)",
} as const;

/** GSAP without ScrollTrigger: the same module instance `loadGsap()` resolves to. */
export function loadGsapCore(): Promise<typeof GsapType> {
  if (!corePending) {
    corePending = import("gsap").then((module) => module.gsap);
    corePending.catch(() => {
      corePending = null;
    });
  }
  return corePending;
}

export function loadGsap(): Promise<Loaded> {
  if (!pending) {
    pending = Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([gsapModule, stModule]) => {
      const gsap = gsapModule.gsap;
      const ScrollTrigger = stModule.ScrollTrigger;
      gsap.registerPlugin(ScrollTrigger);
      // Mobile URL-bar show/hide must not re-layout every trigger.
      ScrollTrigger.config({ ignoreMobileResize: true });
      loadedTrigger = ScrollTrigger;
      void document.fonts?.ready.then(requestRefresh);
      return { gsap, ScrollTrigger };
    });
    pending.catch(() => {
      pending = null;
    });
  }
  return pending;
}

/** One `ScrollTrigger.refresh()` soon; calls within 120 ms share it (each refresh re-measures the page). */
export function requestRefresh() {
  if (!loadedTrigger) return;
  window.clearTimeout(refreshTimer);
  refreshTimer = window.setTimeout(() => loadedTrigger?.refresh(), 120);
}
