import type { ReactNode } from "react";

import type { LearningPathPricing } from "@/lib/api/learning-paths";
import { cn } from "@/lib/cn";
import { formatMoney, formatNumber } from "@/lib/format";

export const money = (amount: number, currency: string) => (
  <bdi dir="ltr" className="tabular-nums">
    {formatMoney(amount, currency)}
  </bdi>
);

/**
 * The one price breakdown: list price, the student's discount, what a plan covers, and one total.
 * Every page shows this same block, from the server's `pricing`.
 */
export function PriceLine({ pricing, currency, className }: { pricing: LearningPathPricing; currency: string; className?: string }) {
  const rows: { label: string; value: ReactNode; tone?: string }[] = [];
  const discounted = pricing.discount_total > 0 || pricing.plan_covered_total > 0;
  if (discounted && pricing.list_total > 0) rows.push({ label: "السعر", value: money(pricing.list_total, currency) });
  if (pricing.discount_total > 0) {
    rows.push({
      label: `خصمك ${formatNumber(pricing.discount_percent)}%`,
      value: <>−{money(pricing.discount_total, currency)}</>,
      tone: "text-green",
    });
  }
  if (pricing.plan_covered_total > 0) rows.push({ label: "يغطيها اشتراكك", value: <>−{money(pricing.plan_covered_total, currency)}</>, tone: "text-green" });
  return (
    <dl className={cn("m-0 flex flex-col gap-1.5 text-sm", className)}>
      {rows.map((row) => (
        <div key={row.label} className={cn("flex items-baseline justify-between gap-3", row.tone)}>
          <dt className={row.tone ? undefined : "text-fg-muted"}>{row.label}</dt>
          <dd className="m-0">{row.value}</dd>
        </div>
      ))}
      <div className="flex items-baseline justify-between gap-3 border-t border-line pt-1.5 text-base font-bold">
        <dt>الإجمالي</dt>
        <dd className="m-0">{pricing.total > 0 ? money(pricing.total, currency) : "بدون تكلفة إضافية"}</dd>
      </div>
      {pricing.needs_review ? <p className="m-0 text-xs leading-5 text-fg-muted">خصمك الشخصي قيد المراجعة، وسيظهر هنا فور اعتماده.</p> : null}
    </dl>
  );
}
