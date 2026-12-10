"use client";

import { useEffect } from "react";

import { useAuthStore } from "@/lib/auth/store";
import { captureExpertShare, linkExpertShareVisits } from "@/lib/expert-share";

/**
 * `?expert=<key>&utm_medium=expert_share` on any page: reports the landing for the expert's share stats, and
 * links the visits this browser kept once the visitor is signed in. Renders nothing.
 */
export function ExpertShareTracking() {
  const status = useAuthStore((state) => state.status);

  useEffect(() => {
    void captureExpertShare();
  }, []);

  useEffect(() => {
    if (status === "authenticated") void linkExpertShareVisits();
  }, [status]);

  return null;
}
