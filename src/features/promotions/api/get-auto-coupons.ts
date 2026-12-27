import "server-only";

import { cache } from "react";

import { listAutoCoupons, type AutoCoupon } from "@/lib/api/promotions";
import { cachedRead } from "@/lib/api/server-cache";

/** `POST /api/revalidate?tag=auto-coupons` shows an admin change at once. */
export const AUTO_COUPONS_CACHE_TAG = "auto-coupons";

// Like the announcement bar: a minute is the most a visitor sees a coupon that staff have just stopped.
const read = cachedRead(60, [AUTO_COUPONS_CACHE_TAG]);

/** The coupons every price shows, read once per request. A failed read shows full prices. */
export const getAutoCoupons = cache(async (): Promise<AutoCoupon[]> => {
  try {
    return (await listAutoCoupons(read)).coupons;
  } catch (error) {
    console.error("[promotions] request failed", error);
    return [];
  }
});
