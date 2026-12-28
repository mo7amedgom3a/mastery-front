"use client";

import { useEffect, useRef } from "react";

/**
 * Runs `onRestored` when the browser brings this page back from the back/forward cache: the visitor left
 * for another site and pressed "back", and finds the page exactly as it was, busy buttons included.
 */
export function usePageRestored(onRestored: () => void): void {
  const latest = useRef(onRestored);
  useEffect(() => {
    latest.current = onRestored;
  }, [onRestored]);

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) latest.current();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);
}
