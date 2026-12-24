/**
 * Checks when "subscribe instead" is offered, and the numbers it shows.
 * Run with `npm run test:plan-offer`.
 */
import assert from "node:assert/strict";

import { offerForCart, offerForPath, offerForProduct, parsePicks, toOfferPlans, type OfferCartLine, type OfferPathStep } from "../src/features/subscriptions/model/plan-offer";
import type { PlanVM } from "../src/features/subscriptions/model/plans";

const vm = (slug: string, planType: PlanVM["planType"], interval: PlanVM["interval"], amount: number, extra: Partial<PlanVM> = {}) =>
  ({ id: slug, slug, title: slug, audience: "individual", planType, interval, amount, libraryCount: planType === "full_library" ? 289 : null, selectionAllowance: planType === "choose_x" ? 5 : null, ...extra }) as PlanVM;

// Production prices on 2026-12-17.
const plans = toOfferPlans([
  vm("business", "full_library", "year", 10, { audience: "company" }),
  vm("standard", "standard", "month", 29),
  vm("plus-month", "full_library", "month", 69),
  vm("plus-month-dear", "full_library", "month", 99),
  vm("plus-year", "full_library", "year", 399),
  vm("skill-year", "choose_x", "year", 299),
]);

// Company and standard plans never count; the cheapest of each kind wins.
assert.deepEqual(plans.map((p) => p.slug), ["plus-month", "plus-year", "skill-year"]);

const product = (kind: string, amount: number | null) => offerForProduct({ kind, id: 50, amount }, plans);

// Product page: at or above the monthly price.
assert.equal(product("course", 68.99), null);
assert.ok(product("course", 69));
const course = product("course", 129);
assert.ok(course);
assert.deepEqual(course.library.map((o) => [o.plan.slug, o.perMonth, o.savePercent, o.cheaper]), [
  ["plus-month", 69, null, true],
  ["plus-year", 33.25, 52, false],
]);
assert.equal(course.skill?.perCourse, 59.8);
assert.deepEqual(course.skill?.picks, ["course-50"]);
assert.equal(product("course", 69)?.library[0].cheaper, false);

// Coverage by kind: Skill takes courses only.
assert.equal(product("package", 532)?.skill, null);
assert.equal(product("diploma", 490)?.skill, null);
for (const kind of ["live_diploma", "bundle", "consultation"]) assert.equal(product(kind, 990), null);
for (const amount of [null, 0]) assert.equal(product("course", amount), null);

// No plans, or yearly only.
assert.equal(offerForProduct({ kind: "course", id: 1, amount: 129 }, []), null);
const yearly = plans.filter((p) => p.interval === "year");
assert.equal(offerForProduct({ kind: "course", id: 1, amount: 129 }, yearly), null);
assert.deepEqual(offerForProduct({ kind: "package", id: 1, amount: 532 }, yearly)?.library.map((o) => o.plan.slug), ["plus-year"]);

// Cart.
const line = (kind: string, id: number, unitAmount: number, discountAmount = 0): OfferCartLine => ({ kind, id, title: `${kind} ${id}`, unitAmount, discountAmount });
const cart = offerForCart([line("course", 1, 129), line("course", 2, 129), line("course", 3, 129)], plans);
assert.equal(cart?.compared, 387);
assert.deepEqual(cart?.skill?.picks, ["course-1", "course-2", "course-3"]);
assert.equal(offerForCart([line("course", 1, 129), line("course", 2, 129)], plans)?.skill, null, "258 is below the Skill price");
assert.equal(offerForCart([1, 2, 3, 4, 5, 6].map((id) => line("course", id, 129)), plans)?.skill, null, "six courses do not fit in five picks");
assert.equal(offerForCart([line("course", 1, 100, 35)], plans), null, "65 after the coupon");
const mixed = offerForCart([line("course", 1, 129), line("live_diploma", 1, 990), line("consultation", 4, 80)], plans);
assert.equal(mixed?.compared, 129);
assert.deepEqual(mixed?.excluded, ["live_diploma 1", "consultation 4"]);
assert.equal(offerForCart([line("live_diploma", 1, 990)], plans), null);
assert.equal(offerForCart([], plans), null);

// Learning path: a monthly plan is paid every month of it.
const step = (id: number, amount: number, start: string | null, end: string | null, productType = "course"): OfferPathStep => ({ productType, slug: `${productType}-${id}`, amount, start, end });
const path = offerForPath([step(1, 129, "2027-01-01", "2027-02-01"), step(2, 129, "2027-02-01", "2027-03-01"), step(3, 258, "2027-03-01", "2027-04-25")], 0, plans);
assert.equal(path?.months, 4);
assert.deepEqual(path?.library.map((o) => [o.plan.slug, o.cost]), [["plus-month", 276], ["plus-year", 399]]);
assert.equal(path?.skill?.plan.slug, "skill-year");
// Monthly over the whole path costs more than the courses: nothing to offer.
assert.equal(offerForPath([step(1, 129, "2027-01-01", "2027-04-25")], 0, plans), null);
// The path's own discount counts: 258 - 50% = 129, less than two months.
assert.equal(offerForPath([step(1, 258, "2027-01-01", "2027-02-20")], 50, plans), null);
// Over a year: two yearly payments, and one year of Skill is not enough.
const long = offerForPath([step(1, 500, "2027-01-01", "2027-06-01"), step(2, 500, "2027-06-01", "2028-03-01")], 0, plans);
assert.deepEqual(long?.library.map((o) => [o.plan.slug, o.cost]), [["plus-month", 966], ["plus-year", 798]]);
assert.equal(long?.skill, null);
assert.equal(offerForPath([step(1, 500, null, null)], 0, plans), null);
assert.equal(offerForPath([step(1, 900, "2027-01-01", "2027-02-01", "live_diploma")], 0, plans), null);

// Sold separately: a recording of a live program is in no plan.
const apart = plans.map((plan) => ({ ...plan, soldSeparately: ["diploma-401", "course-389"] }));
assert.equal(offerForProduct({ kind: "diploma", id: 401, amount: 490 }, apart), null);
assert.ok(offerForProduct({ kind: "diploma", id: 402, amount: 490 }, apart));
const apartCart = offerForCart([line("diploma", 401, 490), line("course", 1, 129)], apart);
assert.deepEqual([apartCart?.compared, apartCart?.excluded], [129, ["diploma 401"]]);
assert.equal(offerForCart([line("course", 389, 490)], apart), null);
const twoMonths = ["2027-01-01", "2027-02-20"] as const;
assert.equal(offerForPath([step(389, 900, ...twoMonths)], 0, apart), null);
assert.equal(offerForPath([step(389, 900, ...twoMonths), step(2, 300, ...twoMonths)], 0, apart)?.compared, 300);

// `?pick=` takes catalog slugs only.
assert.deepEqual(parsePicks("course-50,course-51,course-50"), ["course-50", "course-51"]);
assert.deepEqual(parsePicks("//evil.com,<b>,,Course 1"), []);
assert.deepEqual(parsePicks(null), []);

console.log("plan offer: all checks passed");
