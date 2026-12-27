import type { Route } from "next";

import { routes } from "@/config/routes";
import type { Interval, PlanVM } from "@/features/subscriptions/model/plans";

/**
 * "Subscribe instead": when a plan opens what the visitor is about to buy, and much more, for about
 * the same money. Pure rules, shared by the product page, the cart and the learning path. Every
 * number comes from the published plans, so a price change in the admin changes the offer.
 */

/** A published individual plan, reduced to what the offer card needs (it is sent to the browser). */
export type OfferPlan = {
  id: string;
  slug: string;
  title: string;
  planType: "full_library" | "choose_x";
  interval: Interval;
  /** Charged for the first period: with the automatic coupon, when one covers the plan. */
  amount: number;
  /** Charged for each later period, when it is more than the first. */
  renewalAmount?: number;
  /** Full library: how many programs it opens today. */
  libraryCount: number | null;
  /** Choose-X: how many courses the subscriber picks. */
  allowance: number | null;
  /** Slugs of products no subscription includes. */
  soldSeparately: string[];
};

export type LibraryOption = {
  plan: OfferPlan;
  /** Per month: the price itself, or a twelfth of a yearly one. */
  perMonth: number;
  /** Yearly only: what it saves against twelve monthly payments, in percent. */
  savePercent: number | null;
  /** Paid for the whole comparison: one payment, or every payment a learning path needs. */
  cost: number;
  /** `cost` is below what buying separately costs. */
  cheaper: boolean;
};

export type SkillOption = { plan: OfferPlan; allowance: number; perCourse: number; picks: string[] };

export type PlanOffer = {
  /** What the visitor would pay for the things the plan covers. */
  compared: number;
  coveredCount: number;
  /** Full-library plans; the first one is shown first. Never empty. */
  library: LibraryOption[];
  skill: SkillOption | null;
  /** In the cart but outside the plan: still bought on their own. */
  excluded: string[];
  /** Learning path: how many months the covered steps take. */
  months: number | null;
};

// Mirrors the backend's `subscriptions/domain/catalog.py`. Live diplomas, bundles and consultations are sold on their own.
const LIBRARY_KINDS: ReadonlySet<string> = new Set(["course", "diploma", "package"]);
const CHOOSE_X_KINDS: ReadonlySet<string> = new Set(["course"]);

const isSoldSeparately = (slug: string | null, plans: readonly OfferPlan[]) =>
  slug !== null && plans.some((plan) => plan.soldSeparately.includes(slug));

const cents = (value: number) => Math.round(value * 100) / 100;

/** Individual plans that open the library or let the subscriber pick courses: the cheapest per type and interval. */
export function toOfferPlans(plans: readonly PlanVM[]): OfferPlan[] {
  const best = new Map<string, OfferPlan>();
  for (const plan of plans) {
    if (plan.audience !== "individual" || plan.planType === "standard" || plan.amount <= 0) continue;
    if (plan.planType === "choose_x" && !plan.selectionAllowance) continue;
    const key = `${plan.planType}:${plan.interval}`;
    const current = best.get(key);
    if (current && current.amount <= plan.amount) continue;
    best.set(key, {
      id: plan.id,
      slug: plan.slug,
      title: plan.title,
      planType: plan.planType,
      interval: plan.interval,
      amount: plan.amount,
      libraryCount: plan.libraryCount,
      allowance: plan.selectionAllowance,
      soldSeparately: plan.soldSeparately ?? [],
    });
  }
  return [...best.values()];
}

/** The plans at the price an automatic coupon gives them (`net` is null when none does). */
export function discountedPlans(plans: readonly OfferPlan[], net: (plan: OfferPlan) => { amount: number; lasts: boolean } | null): OfferPlan[] {
  return plans.map((plan) => {
    const priced = net(plan);
    return priced ? { ...plan, amount: priced.amount, ...(priced.lasts ? {} : { renewalAmount: plan.amount }) } : plan;
  });
}

const find = (plans: readonly OfferPlan[], type: OfferPlan["planType"], interval: Interval) =>
  plans.find((plan) => plan.planType === type && plan.interval === interval) ?? null;

function libraryOption(plans: readonly OfferPlan[], interval: Interval, compared: number, months: number | null): LibraryOption | null {
  const plan = find(plans, "full_library", interval);
  if (!plan) return null;
  const monthly = find(plans, "full_library", "month");
  const payments = months === null ? 1 : Math.ceil(months / (interval === "year" ? 12 : 1));
  const cost = cents(plan.amount + (plan.renewalAmount ?? plan.amount) * (payments - 1));
  const saved = interval === "year" && monthly ? Math.round((1 - plan.amount / (monthly.amount * 12)) * 100) : 0;
  return {
    plan,
    perMonth: interval === "year" ? cents(plan.amount / 12) : plan.amount,
    savePercent: saved > 0 ? saved : null,
    cost,
    cheaper: cost < compared,
  };
}

/** The Choose-X plan next to the library: monthly when one is published, else yearly. */
function skillPlan(plans: readonly OfferPlan[]): { plan: OfferPlan; allowance: number } | null {
  const plan = find(plans, "choose_x", "month") ?? find(plans, "choose_x", "year");
  return plan?.allowance ? { plan, allowance: plan.allowance } : null;
}

/** One product. Shown when a month of the library costs no more than the product. */
export function offerForProduct(product: { kind: string; id: number; amount: number | null }, plans: readonly OfferPlan[]): PlanOffer | null {
  const { kind, amount } = product;
  if (!amount || amount <= 0 || !LIBRARY_KINDS.has(kind) || isSoldSeparately(`${kind}-${product.id}`, plans)) return null;
  const month = libraryOption(plans, "month", amount, null);
  const year = libraryOption(plans, "year", amount, null);
  const lead = month ?? year;
  if (!lead || lead.cost > amount) return null;

  const skill = CHOOSE_X_KINDS.has(kind) ? skillPlan(plans) : null;
  const perCourse = skill ? cents(skill.plan.amount / skill.allowance) : 0;
  return {
    compared: amount,
    coveredCount: 1,
    library: [month, year].filter((option) => option !== null),
    skill: skill && perCourse < amount ? { ...skill, perCourse, picks: [`${kind}-${product.id}`] } : null,
    excluded: [],
    months: null,
  };
}

/** Choose-X for several courses: they all fit in the picks, and cost more than the plan on their own. */
function skillForCourses(courses: readonly { slug: string; amount: number }[], plans: readonly OfferPlan[]): SkillOption | null {
  const skill = skillPlan(plans);
  if (!skill || courses.length < 2 || courses.length > skill.allowance) return null;
  const total = courses.reduce((sum, course) => sum + course.amount, 0);
  if (total <= skill.plan.amount) return null;
  return { ...skill, perCourse: cents(skill.plan.amount / skill.allowance), picks: courses.map((course) => course.slug) };
}

export type OfferCartLine = { kind: string; id: number; title: string; unitAmount: number; discountAmount: number };

/** The cart: only what the plan covers is compared, after coupons and without certificate add-ons. */
export function offerForCart(lines: readonly OfferCartLine[], plans: readonly OfferPlan[]): PlanOffer | null {
  const paid = (line: OfferCartLine) => Math.max(0, line.unitAmount - line.discountAmount);
  const inPlan = (line: OfferCartLine) => LIBRARY_KINDS.has(line.kind) && !isSoldSeparately(`${line.kind}-${line.id}`, plans);
  const covered = lines.filter(inPlan);
  const compared = cents(covered.reduce((sum, line) => sum + paid(line), 0));
  if (compared <= 0) return null;
  const month = libraryOption(plans, "month", compared, null);
  const year = libraryOption(plans, "year", compared, null);
  const lead = month ?? year;
  if (!lead || lead.cost > compared) return null;

  const onlyCourses = covered.every((line) => CHOOSE_X_KINDS.has(line.kind));
  return {
    compared,
    coveredCount: covered.length,
    library: [month, year].filter((option) => option !== null),
    skill: onlyCourses
      ? skillForCourses(
          covered.map((line) => ({ slug: `${line.kind}-${line.id}`, amount: paid(line) })),
          plans,
        )
      : null,
    excluded: lines.filter((line) => !inPlan(line)).map((line) => line.title),
    months: null,
  };
}

export type OfferPathStep = {
  productType: string | null;
  slug: string | null;
  /** List price; the path's own discount is applied here. */
  amount: number | null;
  start: string | null;
  end: string | null;
};

const MONTH_MS = (365.25 / 12) * 86_400_000;

/** Calendar months from the first step's start to the last one's end, rounded up; null without dates. */
export function pathMonths(steps: readonly Pick<OfferPathStep, "start" | "end">[]): number | null {
  const starts = steps.flatMap((step) => step.start ?? []).toSorted();
  const ends = steps.flatMap((step) => step.end ?? step.start ?? []).toSorted();
  if (starts.length === 0 || ends.length === 0) return null;
  return Math.max(1, Math.ceil((Date.parse(ends[ends.length - 1]) - Date.parse(starts[0])) / MONTH_MS));
}

/**
 * A learning path: `steps` are those still to buy. A path runs for months, so a monthly plan is
 * charged every month of it; only plans that still cost less than buying are offered.
 */
export function offerForPath(steps: readonly OfferPathStep[], discountPercent: number, plans: readonly OfferPlan[]): PlanOffer | null {
  const covered = steps.filter(
    (step) => step.productType !== null && LIBRARY_KINDS.has(step.productType) && (step.amount ?? 0) > 0 && !isSoldSeparately(step.slug, plans),
  );
  const paid = (step: OfferPathStep) => cents((step.amount ?? 0) * (1 - discountPercent / 100));
  const compared = cents(covered.reduce((sum, step) => sum + paid(step), 0));
  const months = pathMonths(covered);
  // Without dates nobody can say what a monthly plan would cost in total.
  if (compared <= 0 || months === null) return null;
  const library = (["month", "year"] as const)
    .map((interval) => libraryOption(plans, interval, compared, months))
    .filter((option) => option !== null && option.cheaper) as LibraryOption[];
  if (library.length === 0) return null;

  const courses = covered.flatMap((step) => (step.slug ? [{ slug: step.slug, amount: paid(step) }] : []));
  const skill =
    courses.length === covered.length && covered.every((step) => CHOOSE_X_KINDS.has(step.productType as string))
      ? skillForCourses(courses, plans)
      : null;
  return {
    compared,
    coveredCount: covered.length,
    library,
    // Priced for one period: only offered when the path ends inside it.
    skill: skill && months <= (skill.plan.interval === "year" ? 12 : 1) ? skill : null,
    excluded: [],
    months,
  };
}

/* ---------- Courses to pick after subscribing to a Choose-X plan (`?pick=course-50,course-51`) ---------- */

const PICK_SLUG = /^[a-z0-9][a-z0-9-]{0,118}$/;
const MAX_PICKS = 12;

/** The catalog slugs in a `pick` parameter; anything that isn't one is dropped. */
export function parsePicks(value: string | null | undefined): string[] {
  return [...new Set((value ?? "").split(",").filter((slug) => PICK_SLUG.test(slug)))].slice(0, MAX_PICKS);
}

export function skillHref(skill: SkillOption): Route {
  return routes.subscriptionPicking(skill.plan.slug, skill.picks);
}
