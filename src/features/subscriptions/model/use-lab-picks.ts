"use client";

import { useQueries, useQuery } from "@tanstack/react-query";

import { subscriptionQueries } from "@/lib/api/subscriptions";
import { useAuthStore } from "@/lib/auth/store";

export type LabPicks = {
  /** Picks the subscriber still has, over their live plans. */
  remaining: number;
  allowance: number;
  /** Labs they can open now by picking them (API slugs). */
  pickable: ReadonlySet<string>;
};

const NONE: LabPicks = { remaining: 0, allowance: 0, pickable: new Set() };

/**
 * Lab picks the signed-in subscriber has not used yet (Mastery Plus picks 9). A lab they can pick is not
 * a lab to subscribe for: the labs hub and the locked lab page send them to pick it instead.
 */
export function useLabPicks(): LabPicks {
  const signedIn = useAuthStore((state) => state.status) === "authenticated";
  const mine = useQuery({ ...subscriptionQueries.mine(), enabled: signedIn });
  const live = signedIn ? (mine.data ?? []).filter((subscription) => subscription.status === "active") : [];
  const states = useQueries({ queries: live.map((subscription) => subscriptionQueries.labs(subscription.subscription_id)) });
  const open = states.flatMap(({ data }) => (data && data.mode === "custom" && data.can_pick && data.remaining > 0 ? [data] : []));
  if (open.length === 0) return NONE;
  return {
    remaining: open.reduce((sum, state) => sum + state.remaining, 0),
    allowance: open.reduce((sum, state) => sum + state.allowance, 0),
    pickable: new Set(open.flatMap((state) => (state.available ?? []).map((lab) => lab.slug))),
  };
}
