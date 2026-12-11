import { formatMoney } from "@/lib/format";

import type { LabAccess, LabUnlockPlanRef } from "../api/contract";

/** The lab every visitor can run (guests included): the CTA target on the landing page and the paywall. */
export const FREE_LAB_SLUG = "launch-week-showcase";
export const FREE_LAB_TITLE = "أسبوع إطلاق المنتج";

/** How a plan opens a lab. */
export const UNLOCK_MODE_LABELS: Record<LabUnlockPlanRef["access_mode"], string> = {
  all: "كل المعامل",
  included: "ضمن الخطة",
  selectable: "اختر من المعامل",
};

const INTERVAL_LABELS: Record<string, string> = { month: "شهرياً", year: "سنوياً" };

/** "$29 / شهرياً" for an unlock plan. */
export function unlockPlanPrice(plan: Pick<LabUnlockPlanRef, "price" | "currency_code" | "billing_interval">): string {
  const amount = formatMoney(Number(plan.price) || 0, plan.currency_code || undefined);
  const every = INTERVAL_LABELS[plan.billing_interval];
  return every ? `${amount} / ${every}` : amount;
}

export function isLabLocked(access: LabAccess | null | undefined): access is LabAccess & { state: "locked" } {
  return access?.state === "locked";
}

/** The bundled hub cards `deal-recovery-*` are scenarios of the single `deal-recovery` API lab. */
export function apiLabSlug(slug: string): string {
  return slug.startsWith("deal-recovery-") ? "deal-recovery" : slug;
}
