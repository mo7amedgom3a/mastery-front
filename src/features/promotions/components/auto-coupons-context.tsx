"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { listMyAutoCoupons, type AutoCoupon } from "@/lib/api/promotions";
import { useAuthStore } from "@/lib/auth/store";
import type { Pricing } from "@/lib/pricing";

import { bestAutoCoupon, couponEndsAt, withAutoCoupon, type AutoDiscount } from "../model/auto-coupons";

const AutoCouponsContext = createContext<readonly AutoCoupon[]>([]);

/** setTimeout can't wait longer than this. */
const MAX_WAIT_MS = 2 ** 31 - 1;

/**
 * The coupons that apply by themselves, read once in the root layout so the first HTML already shows the
 * discounted prices. A coupon leaves by itself when it ends, and one a signed-in customer has used up
 * (or can't use) is dropped for them, so nobody is shown a price they won't get.
 */
export function AutoCouponsProvider({ coupons, children }: { coupons: readonly AutoCoupon[]; children: ReactNode }) {
  const signedIn = useAuthStore((state) => state.status === "authenticated");
  const [ended, setEnded] = useState<ReadonlySet<string>>(new Set());
  const [mine, setMine] = useState<ReadonlySet<string> | null>(null);
  const any = coupons.length > 0;

  useEffect(() => {
    let timer = 0;
    const check = () => {
      const now = Date.now();
      const ends = coupons.flatMap((coupon) => {
        const at = couponEndsAt(coupon);
        return at === null ? [] : [{ code: coupon.code, at }];
      });
      setEnded(new Set(ends.filter(({ at }) => at <= now).map(({ code }) => code)));
      const next = Math.min(...ends.filter(({ at }) => at > now).map(({ at }) => at));
      if (Number.isFinite(next)) timer = window.setTimeout(check, Math.min(next - now + 250, MAX_WAIT_MS));
    };
    check();
    return () => window.clearTimeout(timer);
  }, [coupons]);

  useEffect(() => {
    if (!signedIn || !any) return;
    const controller = new AbortController();
    listMyAutoCoupons({ signal: controller.signal })
      .then(({ codes }) => setMine(new Set(codes)))
      // The pay step asks the backend anyway; until then the public price stands.
      .catch(() => undefined);
    return () => {
      controller.abort();
      setMine(null);
    };
  }, [signedIn, any]);

  const usable = useMemo(
    () => coupons.filter((coupon) => !ended.has(coupon.code) && (!signedIn || mine === null || mine.has(coupon.code))),
    [coupons, ended, mine, signedIn],
  );
  return <AutoCouponsContext.Provider value={usable}>{children}</AutoCouponsContext.Provider>;
}

export function useAutoCoupons(): readonly AutoCoupon[] {
  return useContext(AutoCouponsContext);
}

/** The price to draw: with the best automatic coupon, or as it was. */
export function useAutoPrice(price: Pricing): { price: Pricing; applied: AutoDiscount | null } {
  const coupons = useAutoCoupons();
  return useMemo(() => withAutoCoupon(price, coupons), [price, coupons]);
}

/** The automatic discount on one amount, for prices that aren't a `Pricing` (plans, the pay dialog). */
export function useAutoDiscount(type: string, slug: string | null, amount: number | null): AutoDiscount | null {
  const coupons = useAutoCoupons();
  return useMemo(() => (slug && amount ? bestAutoCoupon({ type, slug, amount, currency: null }, coupons) : null), [type, slug, amount, coupons]);
}
