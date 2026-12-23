import { create } from "zustand";

import { useAuthStore } from "@/lib/auth/store";
import { trackAuth } from "@/lib/observability/behavior";

export type SignInRequest = {
  /** The dialog's heading: what signing in is for («سجّل الدخول لإتمام الدفع»). */
  title?: string;
  /** One line under the heading. */
  lead?: string;
  /** The form shown first; the other is a tab away. */
  tab?: "login" | "register";
  /** Where the request came from, for analytics. */
  surface?: string;
  /** Runs once signed in (login or a new account), on the same page with everything as it was. */
  onSignedIn?: () => void;
};

type SignInGateState = {
  request: SignInRequest | null;
  open: (request: SignInRequest) => void;
  close: () => void;
  /** Signed in: closes the dialog, then continues what asked for it. */
  done: () => void;
};

export const useSignInGate = create<SignInGateState>()((set, get) => ({
  request: null,
  open: (request) => set({ request }),
  close: () => set({ request: null }),
  done: () => {
    const next = get().request?.onSignedIn;
    set({ request: null });
    next?.();
  },
}));

/**
 * An action needs an account: sign in (or create one) in a dialog over the page, and come back to exactly what
 * was open (the pay dialog with its coupon, a booking step, a scrolled section). Nothing navigates, so nothing is
 * lost. Already signed in: `onSignedIn` runs at once.
 */
export function requestSignIn(request: SignInRequest = {}): void {
  if (useAuthStore.getState().status === "authenticated") {
    request.onSignedIn?.();
    return;
  }
  trackAuth("auth_gate_opened", request.surface ? { surface: request.surface } : undefined);
  useSignInGate.getState().open(request);
}
