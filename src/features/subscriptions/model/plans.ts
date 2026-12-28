import type { Route } from "next";

import { routes } from "@/config/routes";
import type { SubscriptionFeature, SubscriptionPlan, SubscriptionPlanLab } from "@/lib/api/subscriptions";
import { formatCount, formatMoney } from "@/lib/format";

export type Audience = "individual" | "company";
export type Interval = "month" | "year";

export type PlanFeatureVM = {
  key: string;
  icon: string | null;
  title: string;
  description: string | null;
  /** Per-plan detail, e.g. "جلستان شهرياً". */
  value: string | null;
  highlighted: boolean;
};

export type PlanLabVM = { labId: string; slug: string | null; title: string };

/** Interactive labs in a plan: `all` of them, or `custom` (`included` for everyone + pick `allowance` from `selectable`). */
export type PlanLabsVM = { mode: "none" | "all" | "custom"; allowance: number; included: PlanLabVM[]; selectable: PlanLabVM[] };

/** One line of what a plan opens (`included`, or `limited` to a number) or does not open (`not_included`). */
export type PlanCoverageVM = { key: string; status: "included" | "limited" | "not_included"; label: string; note: string };

export type PlanResourceVM = { productId: string; title: string; type: string; selectable: boolean };

export type PlanVM = {
  id: string;
  /** The catalog product behind the plan: what a gift of it buys. */
  productId: string;
  slug: string;
  href: Route;
  title: string;
  subtitle: string | null;
  summary: string | null;
  description: string | null;
  audience: Audience;
  interval: Interval;
  planType: "standard" | "full_library" | "choose_x";
  /** What the subscriber pays per interval now (number for maths, string for display). */
  amount: number;
  price: string;
  /** The list price, struck through while an offer runs. */
  originalPrice: string | null;
  offer: { label: string; percent: number; endsAt: string | null } | null;
  /** Monthly equivalent of a yearly price, e.g. "$20.75 / شهر". */
  perMonth: string | null;
  /** Glowing card: a yearly plan with a live offer, one the admin featured, or an individual full-library plan («ماستري بلس»). */
  spotlight: boolean;
  featured: boolean;
  features: PlanFeatureVM[];
  cardItems: string[];
  resources: PlanResourceVM[];
  selectionAllowance: number | null;
  maxSeats: number;
  /** Full-library plans: how many published courses and diplomas they grant today. */
  libraryCount: number | null;
  /** Company plans: `amount` is per employee (seat), for a team of `minSeats`–`maxSeats`. */
  perSeat: boolean;
  minSeats: number;
  /** VAT added at checkout on seats × price (0 = none). */
  taxPercent: number;
  /** Annual individual plans: how many years can be paid at once, without automatic renewal. Empty when not offered. */
  prepaidYears: number[];
  labs: PlanLabsVM;
  /** Slugs of products no subscription includes: recordings of live programs, sold on their own. */
  soldSeparately: string[];
  /** Points for «ماستري الذكي» each month, each employee on company plans. Null: none, or points are not in use. */
  aiPoints: number | null;
  /** The plan's column in the compare-plans table, as the admin set it. */
  comparison: PlanComparisonVM;
  /** What the plan opens and what it does not, most asked-about first. Empty when the API does not send it yet. */
  coverage: PlanCoverageVM[];
};

/** `label` replaces the title as the column heading; `order` places the column (lower first); `hidden` drops it. */
export type PlanComparisonVM = { hidden: boolean; order: number | null; label: string | null };

const toNumber = (value: string | number | null | undefined) => Number(value ?? 0) || 0;

export const PLAN_TYPE_LABELS: Record<PlanVM["planType"], string> = {
  standard: "باقة أساسية",
  full_library: "المكتبة الكاملة",
  choose_x: "اختر برامجك",
};

/** The plan-type tag. Company plans are onboarded by the B2B team, so they never read "اختر برامجك". */
export function planTypeLabel(plan: Pick<PlanVM, "planType" | "audience">): string {
  return plan.audience === "company" ? "يتواصل معك مستشار التدريب" : PLAN_TYPE_LABELS[plan.planType];
}

export const RESOURCE_TYPE_LABELS: Record<string, string> = {
  course: "دورة",
  diploma: "دبلوم",
  live_diploma: "دبلوم مباشر",
  package: "حزمة",
  bundle: "باقة مخصصة",
  consultation: "استشارة",
};

/** Drops a closing "title" from a feature's text: cards print the title right above it. */
function withoutRepeatedTitle(value: string | null, title: string): string | null {
  const quoted = `"${title.trim()}"`;
  const text = value?.trim() ?? "";
  return (text.endsWith(quoted) ? text.slice(0, -quoted.length).trim() : text) || null;
}

export function toPlanVM(plan: SubscriptionPlan): PlanVM {
  const amount = toNumber(plan.effective_price);
  const list = toNumber(plan.price);
  const discount = plan.discount?.is_active ? plan.discount : null;
  const percent = discount && list > 0 ? Math.round(((list - amount) / list) * 100) : 0;
  const interval = plan.billing_interval as Interval;
  const resources = [...(plan.included_products ?? []), ...(plan.plan_type === "choose_x" ? [] : plan.selectable_products ?? [])].map((p) => ({
    productId: p.product_id,
    title: p.title ?? p.slug ?? "",
    type: p.product_type ?? "course",
    selectable: p.access_mode === "selectable",
  }));
  return {
    id: plan.plan_id,
    productId: plan.product_id,
    slug: plan.slug,
    href: routes.subscription(plan.slug),
    title: plan.title ?? plan.slug,
    subtitle: plan.subtitle ?? null,
    summary: plan.short_description ?? null,
    description: plan.description ?? null,
    audience: plan.audience_type as Audience,
    interval,
    planType: plan.plan_type,
    amount,
    // Cents kept: this is the exact amount Stripe charges ("$174.30", not "$174").
    price: formatMoney(amount),
    originalPrice: discount && list > amount ? formatMoney(list) : null,
    offer: discount && percent > 0 ? { label: discount.label?.trim() || "عرض خاص", percent, endsAt: discount.ends_at ?? null } : null,
    perMonth: interval === "year" ? formatMoney(Math.round((amount / 12) * 100) / 100) : null,
    // «ماستري بلس» is the recommended plan whichever way it is billed, so monthly glows like yearly.
    spotlight:
      (interval === "year" && percent > 0) ||
      Boolean(plan.is_featured) ||
      (plan.audience_type === "individual" && plan.plan_type === "full_library"),
    featured: Boolean(plan.is_featured),
    features: (plan.features ?? []).map((f) => ({
      key: f.key,
      icon: f.icon ?? null,
      title: f.title,
      description: f.description ?? null,
      value: withoutRepeatedTitle(f.value ?? null, f.title),
      highlighted: Boolean(f.highlighted),
    })),
    cardItems: plan.card_features ?? [],
    resources,
    selectionAllowance: plan.selection_allowance ?? null,
    maxSeats: plan.max_seats ?? 1,
    libraryCount: plan.library_count ?? null,
    soldSeparately: plan.sold_separately ?? [],
    perSeat: Boolean(plan.per_seat),
    minSeats: plan.min_seats ?? 1,
    taxPercent: toNumber(plan.tax_percent),
    prepaidYears: plan.prepaid_year_options ?? [],
    labs: toPlanLabsVM(plan.labs),
    aiPoints: plan.ai_points_monthly ?? null,
    comparison: {
      hidden: Boolean(plan.comparison?.hidden),
      order: plan.comparison?.sort_order ?? null,
      label: plan.comparison?.label?.trim() || null,
    },
    coverage: (plan.coverage ?? []).map((item) => ({ key: item.key, status: item.status, label: item.label, note: item.note })),
  };
}

/** "سنة واحدة", "سنتان", "3 سنوات". */
export function yearsText(years: number): string {
  return formatCount(years, { one: "سنة واحدة", two: "سنتان", few: "سنوات", many: "سنة" });
}

function toPlanLabsVM(labs: SubscriptionPlan["labs"]): PlanLabsVM {
  const toLab = (lab: SubscriptionPlanLab): PlanLabVM => ({ labId: lab.lab_id, slug: lab.slug ?? null, title: lab.title ?? lab.slug ?? "" });
  const sorted = (list: SubscriptionPlanLab[] | undefined) => (list ?? []).toSorted((a, b) => a.sort_order - b.sort_order).map(toLab);
  return {
    mode: labs?.mode ?? "none",
    allowance: labs?.allowance ?? 0,
    included: sorted(labs?.included),
    selectable: sorted(labs?.selectable),
  };
}

/** "مختبر تفاعلي واحد", "مختبران تفاعليان", "3 مختبرات تفاعلية", "11 مختبراً تفاعلياً". */
function labsCount(count: number): string {
  if (count === 1) return "مختبر تفاعلي واحد";
  if (count === 2) return "مختبران تفاعليان";
  if (count <= 10) return `${count} مختبرات تفاعلية`;
  return `${count} مختبراً تفاعلياً`;
}

/** "اختر مختبراً واحداً", "اختر مختبرين", "اختر 3 مختبرات", "اختر 11 مختبراً". */
function labsPick(count: number): string {
  if (count === 1) return "اختر مختبراً واحداً";
  if (count === 2) return "اختر مختبرين";
  if (count <= 10) return `اختر ${count} مختبرات`;
  return `اختر ${count} مختبراً`;
}

/**
 * What a plan opens in the labs: «كل المختبرات التفاعلية», «3 مختبرات تفاعلية», «اختر 2 مختبرات» or both
 * («3 مختبرات تفاعلية + اختر 2 مختبرات»). Null when the plan has no labs.
 */
export function labsLine(labs: Pick<PlanLabsVM, "mode" | "allowance" | "included">): string | null {
  if (labs.mode === "all") return "كل المختبرات التفاعلية";
  if (labs.mode !== "custom") return null;
  const parts = [
    labs.included.length > 0 ? labsCount(labs.included.length) : null,
    labs.allowance > 0 ? labsPick(labs.allowance) : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" + ") : null;
}

/** The catalog feature that says a plan includes «ماستري الذكي». */
export const AI_FEATURE_KEY = "mastery_ai";

/** "1,000 نقطة شهرياً", for each employee on company plans; null when no points are shown. */
export function aiPointsCount(plan: Pick<PlanVM, "aiPoints" | "audience">): string | null {
  if (!plan.aiPoints) return null;
  const points = formatCount(plan.aiPoints, { one: "نقطة واحدة", two: "نقطتان", few: "نقاط", many: "نقطة" });
  return `${points} شهرياً${plan.audience === "company" ? " لكل موظف" : ""}`;
}

/** «ماستري بلس»: the individual full-library plan, yearly (best value) before monthly. */
export function plusPlan(plans: readonly PlanVM[]): PlanVM | null {
  const plus = plans.filter((plan) => plan.audience === "individual" && plan.planType === "full_library");
  return plus.find((plan) => plan.interval === "year") ?? plus[0] ?? null;
}

export type CatalogFeatureVM = { key: string; icon: string | null; title: string; description: string | null };

export function toCatalogFeatureVM(feature: SubscriptionFeature): CatalogFeatureVM {
  return { key: feature.key, icon: feature.icon ?? null, title: feature.title, description: feature.description ?? null };
}

/** "الوصول لكل المكتبة (120 برنامجاً)": courses, diplomas and professional certificates; null for other plans. */
export function libraryLine(plan: PlanVM): string | null {
  if (plan.planType !== "full_library") return null;
  return plan.libraryCount ? `الوصول لكل المكتبة (${plan.libraryCount} برنامجاً)` : "الوصول لكل برامج المكتبة";
}

/** "ينتهي العرض في 31 أكتوبر" — the end date in Arabic, or null for an open-ended offer. */
export function offerEndsLabel(endsAt: string | null): string | null {
  if (!endsAt) return null;
  const date = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(endsAt) ? endsAt : `${endsAt}Z`);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat("ar", { day: "numeric", month: "long" }).format(date);
}
