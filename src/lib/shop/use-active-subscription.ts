"use client";

import { useEffect } from "react";
import { create } from "zustand";

import { listMySubscriptions } from "@/lib/api/subscriptions";
import { useAuthStore } from "@/lib/auth/store";

/** `unknown` until the session (and, signed in, the subscriptions) have answered. */
export type SubscriberState = "unknown" | "none" | "active";

// A `pending` one may be a checkout nobody finished; cancelled and expired ones can subscribe again.
const LIVE = new Set(["active", "trialing", "past_due", "suspended"]);

/** Plain zustand, not React Query: product pages are static and don't mount a QueryClient (see `use-owned-products.ts`). */
const useSubscriberStore = create<{ customerId: string | null; active: boolean }>(() => ({ customerId: null, active: false }));

let loading: { customerId: string; promise: Promise<void> } | null = null;

function loadSubscriber(customerId: string): Promise<void> {
  if (useSubscriberStore.getState().customerId === customerId) return Promise.resolve();
  if (loading?.customerId === customerId) return loading.promise;
  const promise = listMySubscriptions()
    .then((subscriptions) => {
      // A sign-out or account switch while this was in flight: drop the stale answer.
      if (useAuthStore.getState().user?.customer_id !== customerId) return;
      useSubscriberStore.setState({ customerId, active: subscriptions.some((item) => LIVE.has(item.status)) });
    })
    .catch(() => undefined) // Unknown: no offer, rather than selling a subscriber their own plan.
    .finally(() => {
      if (loading?.promise === promise) loading = null;
    });
  loading = { customerId, promise };
  return promise;
}

/** Whether the visitor already has a subscription. Guests: `none`, and no request. `enabled: false` asks nothing. */
export function useSubscriberState(enabled = true): SubscriberState {
  const status = useAuthStore((state) => state.status);
  const customerId = useAuthStore((state) => (state.status === "authenticated" ? (state.user?.customer_id ?? null) : null));
  const known = useSubscriberStore();

  useEffect(() => {
    if (enabled && customerId) void loadSubscriber(customerId);
  }, [customerId, enabled]);

  if (status === "unauthenticated") return "none";
  if (!customerId || known.customerId !== customerId) return "unknown";
  return known.active ? "active" : "none";
}
