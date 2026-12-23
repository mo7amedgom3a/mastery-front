"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

import { useAuthStore } from "@/lib/auth/store";
import { getClientFingerprint } from "@/lib/customer-tracking";

import type { LandingRowName, PersonalLanding } from "../model/types";

const PersonalLandingContext = createContext<PersonalLanding | null>(null);

/**
 * Asks once for this visitor's order of the product rows (their account's when signed in, else this
 * browser's) and shares it with them. The page itself is cached for everyone and shows the default order.
 */
export function PersonalLandingProvider({ children }: { children: ReactNode }) {
  const [landing, setLanding] = useState<PersonalLanding | null>(null);
  // "" for a guest; null until the session is known, so a learner isn't first shown the browser's order.
  const visitor = useAuthStore((state) =>
    state.status === "authenticated" ? (state.user?.customer_id ?? "") : state.status === "unauthenticated" ? "" : null,
  );

  useEffect(() => {
    if (visitor === null) return;
    const controller = new AbortController();
    const fingerprint = getClientFingerprint();
    fetch("/api/landing/personal", {
      headers: fingerprint ? { "X-Client-Fingerprint": fingerprint } : undefined,
      signal: controller.signal,
    })
      .then((response) => (response.ok ? (response.json() as Promise<PersonalLanding | null>) : null))
      .then(setLanding)
      .catch(() => {
        // Offline or the API is down: the default order stays.
      });
    return () => controller.abort();
  }, [visitor]);

  return <PersonalLandingContext.Provider value={landing}>{children}</PersonalLandingContext.Provider>;
}

/**
 * The visitor's order for one row, handed over only while the row is off screen and before they used it
 * (`touched`): cards never change under someone's eyes. `sectionId` is the row's anchor.
 */
export function usePersonalRow(name: LandingRowName, sectionId: string, touched: boolean): PersonalLanding | null {
  const landing = useContext(PersonalLandingContext);
  const [shown, setShown] = useState<PersonalLanding | null>(null);
  const touchedRef = useRef(touched);
  useEffect(() => {
    touchedRef.current = touched;
  }, [touched]);

  useEffect(() => {
    const section = document.getElementById(sectionId);
    if (!section) return;
    const next = landing?.rows[name]?.personalCount ? landing : null;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting || touchedRef.current) return;
      setShown(next);
      observer.disconnect();
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, [landing, name, sectionId]);

  return shown;
}
