/**
 * The automatic coupon a price shows must be, to the cent, what the backend charges.
 * `CASES` is the same table as `tests/unit/promotions/test_auto_coupon_parity.py` in the backend.
 * Run with `npm run test:auto-coupons`.
 */
import assert from "node:assert/strict";

import { bestAutoCoupon, covers, withAutoCoupon } from "../src/features/promotions/model/auto-coupons";
import { buildQuote } from "../src/features/cart/model/pricing";
import { discountedPlans, offerForPath, offerForProduct, type OfferPlan } from "../src/features/subscriptions/model/plan-offer";
import type { AutoCoupon } from "../src/lib/api/promotions";
import { toPricing } from "../src/lib/pricing";
import type { ResolvedItem } from "../src/lib/shop/contract";

const coupon = (extra: Partial<AutoCoupon> = {}): AutoCoupon => ({
  code: "AUTO", kind: "percent", value: "30", currency_code: "USD", product_types: [], product_slugs: [], named_slugs: [], scoped: false, ...extra,
});

/** [kind, value, cap in cents, minimum in cents, price in cents, expected discount in cents] */
const CASES: [AutoCoupon["kind"], string, number | null, number | null, number, number][] = [
  ["percent", "30", null, null, 6900, 2070],
  ["percent", "35", null, null, 12900, 4515],
  ["percent", "33", null, null, 9999, 3300],
  ["percent", "12.5", null, null, 9999, 1250],
  ["percent", "12.5", null, null, 9996, 1250],
  ["percent", "15", null, null, 4990, 749],
  ["percent", "50", null, null, 101, 51],
  ["percent", "33.33", null, null, 14900, 4966],
  ["percent", "50", 2000, null, 12900, 2000],
  ["percent", "20", null, 10000, 9999, 0],
  ["percent", "20", null, 10000, 10000, 2000],
  ["percent", "100", null, null, 6900, 6900],
  ["fixed", "1000", null, null, 6900, 1000],
  ["fixed", "10000", null, null, 6900, 6900],
];
for (const [kind, value, cap, min, price, expected] of CASES) {
  const got = bestAutoCoupon({ type: "course", slug: "course-1", amount: price / 100, currency: null }, [coupon({ kind, value, max_discount_minor: cap, min_subtotal_minor: min })]);
  assert.equal(got?.discountMinor ?? 0, expected, `${kind} ${value} on ${price}`);
}

// What it covers.
const at = (type: string, slug: string) => ({ type, slug });
assert.ok(covers(coupon(), at("course", "course-1")));
assert.ok(covers(coupon(), at("subscription", "mastery-plus")));
assert.ok(!covers(coupon(), at("live_diploma", "hr")));
assert.ok(!covers(coupon({ scoped: true, product_slugs: ["hr"] }), at("live_diploma", "hr")), "a category never discounts a live diploma");
assert.ok(covers(coupon({ scoped: true, product_slugs: ["hr"], named_slugs: ["hr"] }), at("live_diploma", "hr")));
assert.ok(!covers(coupon({ scoped: true, product_types: ["subscription"] }), at("course", "course-1")));
assert.ok(!covers(coupon({ scoped: true, product_types: ["consultation"] }), at("consultation", "consultation-1")), "booking takes no coupon");

// A card: new price, and the price it replaces.
const card = toPricing(129, null, null, at("course", "course-1"));
assert.deepEqual([withAutoCoupon(card, [coupon({ value: "35" })]).price.current, withAutoCoupon(card, [coupon({ value: "35" })]).price.original], ["$83.85", "$129"]);
assert.equal(withAutoCoupon(toPricing(100, 150, null, at("course", "course-1")), [coupon()]).price.original, "$150");
assert.equal(withAutoCoupon(card, []).price, card);
assert.equal(withAutoCoupon(toPricing(0, 50, null, at("course", "course-1")), [coupon()]).applied, null);
assert.equal(withAutoCoupon(card, [coupon({ code: "A", value: "10" }), coupon({ code: "B", value: "40" })]).applied?.coupon.code, "B");

// The guest cart: one coupon over the lines it covers, only when it beats a typed one.
const item = (id: number, price: number): ResolvedItem => ({
  key: `course:${id}`, kind: "course", id, title: "", image: null, href: "", tag: null, instructor: null, duration: null, courseCount: null,
  available: true, free: false, priceAmount: price, originalAmount: null, purchasable: true,
});
const cart = buildQuote({
  lines: [{ key: "course:1" }, { key: "course:2" }].map((line) => ({ ...line, addons: [] })), currency: "USD",
  items: new Map([item(1, 99.99), item(2, 50)].map((entry) => [entry.key, entry])), autoCoupons: [coupon({ value: "33", scoped: true, product_slugs: ["course-1"] })],
});
assert.deepEqual([cart.totals.discount, cart.totals.total, cart.coupon?.auto, cart.lines[1].discountAmount], [33, 116.99, true, 0]);

// "Subscribe instead": both sides at today's price, and later months at the full one.
const plus: OfferPlan = { id: "1", slug: "plus", title: "plus", planType: "full_library", interval: "month", amount: 69, libraryCount: 1, allowance: null, soldSeparately: [] };
const once = discountedPlans([plus], () => ({ amount: 48.3, lasts: false }));
assert.equal(offerForProduct({ kind: "course", id: 1, amount: 60 }, once)?.library[0].cost, 48.3);
const path = offerForPath([{ productType: "course", slug: "course-1", amount: 500, start: "2027-01-01", end: "2027-03-15" }], 0, once);
assert.equal(path?.library[0].cost, 48.3 + 69 * 2);

console.log(`auto coupons: ${CASES.length} prices and the rules around them ok`);
