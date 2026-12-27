import type { AutoCoupon } from "@/lib/api/promotions";
import { formatMoney } from "@/lib/format";
import type { PricedProduct, Pricing } from "@/lib/pricing";

/**
 * What a coupon that applies by itself takes off one product. Mirrors `promotions/domain/pricing.py` in the
 * backend to the cent: the pay step asks the backend, and must get the price the card showed.
 */

type CouponItem = Pick<PricedProduct, "type" | "slug" | "amount" | "currency">;

export type AutoDiscount = { coupon: AutoCoupon; discountMinor: number; netMinor: number };

const toMinor = (amount: number) => Math.round(amount * 100);

/** The backend sends naive UTC times. */
export function couponEndsAt(coupon: Pick<AutoCoupon, "ends_at">): number | null {
  if (!coupon.ends_at) return null;
  const time = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(coupon.ends_at) ? coupon.ends_at : `${coupon.ends_at}Z`);
  return Number.isFinite(time) ? time : null;
}

export function covers(coupon: AutoCoupon, item: Pick<CouponItem, "type" | "slug">): boolean {
  // A consultation is booked without a coupon step, so its price never shows one.
  if (item.type === "consultation") return false;
  // Live diplomas sell at full price unless a coupon was made for them.
  if (item.type === "live_diploma") return coupon.product_types.includes(item.type) || coupon.named_slugs.includes(item.slug);
  return !coupon.scoped || coupon.product_types.includes(item.type) || coupon.product_slugs.includes(item.slug);
}

/** Off `amountMinor`, in cents. Whole-number arithmetic with half up, as the backend rounds. */
export function discountMinor(coupon: AutoCoupon, amountMinor: number): number {
  const value = Number(coupon.value);
  if (!Number.isFinite(value) || value <= 0 || amountMinor <= 0) return 0;
  const raw = coupon.kind === "percent" ? Math.floor((amountMinor * Math.round(value * 10_000) + 500_000) / 1_000_000) : Math.round(value);
  return Math.max(0, Math.min(raw, coupon.max_discount_minor ?? raw, amountMinor));
}

/** The coupon that takes the most off these lines together (one coupon per order); null when none applies. */
export function bestForLines(lines: readonly (CouponItem & { minor: number })[], coupons: readonly AutoCoupon[]): (AutoDiscount & { covered: boolean[] }) | null {
  const total = lines.reduce((sum, line) => sum + line.minor, 0);
  let best: (AutoDiscount & { covered: boolean[] }) | null = null;
  for (const coupon of coupons) {
    if (coupon.min_subtotal_minor && total < coupon.min_subtotal_minor) continue;
    if (coupon.kind === "fixed" && coupon.currency_code !== (lines[0]?.currency ?? "USD").toUpperCase()) continue;
    const covered = lines.map((line) => covers(coupon, line));
    const off = discountMinor(coupon, lines.reduce((sum, line, index) => sum + (covered[index] ? line.minor : 0), 0));
    if (off > (best?.discountMinor ?? 0)) best = { coupon, discountMinor: off, netMinor: total - off, covered };
  }
  return best;
}

export function bestAutoCoupon(item: CouponItem, coupons: readonly AutoCoupon[]): AutoDiscount | null {
  return bestForLines([{ ...item, minor: toMinor(item.amount) }], coupons);
}

/** A price with the best automatic coupon taken off, and the price it replaces struck through. */
export function withAutoCoupon(price: Pricing, coupons: readonly AutoCoupon[]): { price: Pricing; applied: AutoDiscount | null } {
  const product = price.product;
  const applied = product && !price.free ? bestAutoCoupon(product, coupons) : null;
  if (!product || !applied) return { price, applied: null };
  return {
    applied,
    price: { ...price, current: formatMoney(applied.netMinor / 100, product.currency ?? undefined), original: price.original ?? price.current },
  };
}

/** "30%" or "$10". */
export function couponValueText(coupon: AutoCoupon): string {
  return coupon.kind === "percent" ? `${Number(coupon.value)}%` : formatMoney(Number(coupon.value) / 100, coupon.currency_code);
}
