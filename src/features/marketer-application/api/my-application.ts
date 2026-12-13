"use client";

import { useEffect, useState } from "react";

import { getMarketerProfile, type MarketerProfile } from "@/lib/api/marketer";
import { useAuthStore } from "@/lib/auth/store";

export type MyMarketerApplication =
  | { phase: "checking" }
  | { phase: "none" }
  | { phase: "found"; partner: MarketerProfile["partner"] };

/**
 * Has the signed-in customer already applied to (or joined) the marketer programme? (QA BUG-006.)
 * `/me/affiliate/profile` answers for every marketer status (pending, active, suspended, rejected) and 403 for
 * everyone else. Guests and errors count as "none", so the form stays reachable. A plain fetch, not React Query:
 * the public landing page has no QueryClientProvider.
 */
export function useMyMarketerApplication(): MyMarketerApplication {
  const status = useAuthStore((state) => state.status);
  const userId = useAuthStore((state) => state.user?.customer_id ?? null);
  const [result, setResult] = useState<{ userId: string; value: MyMarketerApplication } | null>(null);

  useEffect(() => {
    if (status !== "authenticated" || !userId) return;
    const controller = new AbortController();
    getMarketerProfile({ signal: controller.signal })
      .then((profile) => setResult({ userId, value: { phase: "found", partner: profile.partner } }))
      .catch(() => {
        // 403 means not a marketer; any other failure also leaves the form reachable rather than blocking it.
        if (!controller.signal.aborted) setResult({ userId, value: { phase: "none" } });
      });
    return () => controller.abort();
  }, [status, userId]);

  if (status === "idle" || status === "loading") return { phase: "checking" };
  if (status !== "authenticated") return { phase: "none" };
  if (!result || result.userId !== userId) return { phase: "checking" };
  return result.value;
}
