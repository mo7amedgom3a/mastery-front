"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";

import { useAuthStore } from "@/lib/auth/store";

// Loaded for signed-in learners only, so visitors download none of it (nor React Query).
const ContinueLearningPanel = dynamic(() => import("./continue-learning-panel"), { ssr: false });

/**
 * For a signed-in learner on the homepage: the program they were last in, with a button straight
 * back into it; without a program yet, the way to their dashboard. Visitors (and the first paint,
 * before the session is known) get `children`: the hero's usual buttons, which this replaces.
 */
export function ContinueLearningCta({ children }: { children: ReactNode }) {
  const user = useAuthStore((state) => (state.status === "authenticated" ? state.user : null));
  if (!user) return children;
  // An account without a real name stores the e-mail there: greet without it then.
  const first = user.full_name?.trim().split(/\s+/)[0] ?? "";
  return <ContinueLearningPanel firstName={first && !first.includes("@") ? first : null} />;
}
