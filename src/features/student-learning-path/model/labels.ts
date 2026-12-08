import type { Route } from "next";

import { routes } from "@/config/routes";
import type { LearningPathStep } from "@/lib/api/learning-paths";
import { productHref } from "@/lib/catalog/product-href";

export const STEP_KIND_LABELS: Record<string, string> = {
  course: "دورة",
  live_diploma: "دبلومة مباشرة",
  package: "باقة",
  lab: "مختبر عملي",
  consultation: "استشارة مع خبير",
  milestone: "محطة مراجعة",
};

export const STEP_STATUS_LABELS: Record<string, string> = {
  pending: "لم تبدأ",
  in_progress: "قيد التعلّم",
  done: "مكتملة",
  skipped: "تم تخطّيها",
};

export const PATH_STATUS_LABELS: Record<string, string> = {
  proposed: "مقترح",
  active: "قيد التنفيذ",
  completed: "مكتمل",
  archived: "مؤرشف",
  superseded: "استُبدل بنسخة أحدث",
  draft: "مسودة",
};

/** What the planner understood about the student (path insights and remembered facts). */
export const INSIGHT_KIND_LABELS: Record<string, string> = {
  pain_point: "ما يعيقك",
  weakness: "يحتاج تقوية",
  strength: "نقطة قوة",
  goal: "هدف",
  constraint: "ظرف تراعيه الخطة",
  preference: "تفضيل",
  budget: "الميزانية",
};

/** Insight kinds in the order the page lists them: what blocks the student first. */
export const INSIGHT_ORDER = ["pain_point", "weakness", "goal", "constraint", "strength", "preference", "budget"] as const;

export function insightRank(kind: string): number {
  const index = (INSIGHT_ORDER as readonly string[]).indexOf(kind);
  return index === -1 ? INSIGHT_ORDER.length : index;
}

/** Where a step leads: the lab, the course the student owns, or the product page to buy or book. */
export function stepHref(step: LearningPathStep): Route | null {
  if (step.kind === "lab" && step.lab_slug) return routes.lab(step.lab_slug);
  if (step.owned && step.kind !== "consultation") return routes.studentAccess;
  if (step.product_slug && step.product_type) return productHref({ product_type: step.product_type, slug: step.product_slug }, step.title);
  return null;
}

/** The first phase that still has something to buy (the "buy phase n" button), or null. */
export function nextPurchasePhase(steps: readonly LearningPathStep[]): number | null {
  const phases = steps.filter((step) => step.purchasable && !step.owned && step.kind !== "consultation").map((step) => step.phase);
  return phases.length > 0 ? Math.min(...phases) : null;
}

export const HOUR_FORMS = { one: "ساعة واحدة", two: "ساعتان", few: "ساعات", many: "ساعة" } as const;
