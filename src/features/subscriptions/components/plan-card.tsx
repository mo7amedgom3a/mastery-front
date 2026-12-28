import { Check } from "lucide-react";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/ui/button";

import { AI_FEATURE_KEY, labsLine, libraryLine, planTypeLabel, type PlanVM } from "../model/plans";
import { CouponPlanPrice } from "./coupon-plan-price";
import { FeatureIcon } from "./feature-icon";
import { PlanPrice } from "./plan-price";

// The price block moved to ./plan-price; these stay importable from here.
export { PlanPrice, perSeatLine, vatLine } from "./plan-price";

/** "لفرق من 10 إلى 49 موظفاً". */
export function teamRangeLabel(plan: Pick<PlanVM, "minSeats" | "maxSeats">): string {
  return `لفرق من ${plan.minSeats} إلى ${plan.maxSeats} موظفاً`;
}

/** Stands in for checkout buttons in the admin's live preview. */
export function PreviewNotice() {
  return (
    <div className="rounded-control border border-line bg-surface-alt px-4 py-3 text-center text-sm font-medium text-fg-muted">
      معاينة المتجر — أزرار الاشتراك معطّلة
    </div>
  );
}

/**
 * One plan as the pricing page shows it. The spotlight plan (yearly with a live offer, or
 * featured by the admin) is wrapped in the animated glow — see styles/subscriptions.css.
 * `preview` (admin live preview) replaces the links with a notice.
 */
export function PlanCard({
  plan,
  action,
  preview = false,
  highlighted = false,
}: {
  plan: PlanVM;
  action?: ReactNode;
  preview?: boolean;
  /** `/subscriptions?lab=…`: this plan opens the lab the visitor came from. */
  highlighted?: boolean;
}) {
  // Individual plans show the admin's own library and labs features (title + detail); the lines worked out
  // from the plan only stand in when it has no such feature.
  const adminWords = (match: (feature: PlanVM["features"][number]) => boolean) =>
    plan.audience === "individual" && plan.features.some(match);
  const library = adminWords((f) => f.key === "full_library") ? null : libraryLine(plan);
  const labs = adminWords((f) => f.icon === "flask-conical") ? null : labsLine(plan.labs);
  // The monthly points are on the plan's page and in the comparison; the card only says it is included.
  // Usually that is its own catalog feature; a plan with points but without the feature gets the line here.
  const aiLine = Boolean(plan.aiPoints) && !plan.features.some((f) => f.key === AI_FEATURE_KEY);
  // These lines are drawn from the plan itself, so the catalog features saying the same are skipped.
  const features = plan.features.filter(
    (f) => !(library && f.key === "full_library") && !(labs && f.icon === "flask-conical"),
  );
  const highlights = features.filter((f) => f.highlighted);
  const shown = highlights.length > 0 ? highlights : features.slice(0, 5);
  const card = (
    <article className={highlighted ? "ma-plan h-full ring-2 ring-accent" : "ma-plan h-full"} aria-labelledby={`plan-${plan.id}`}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {highlighted ? <span className="ma-tag ma-tag--teal">تفتح المعمل</span> : null}
          {plan.spotlight ? <span className="ma-tag ma-tag--coral ma-plan__ribbon">الأفضل قيمة</span> : null}
          <span className="ma-tag ma-tag--soft">{planTypeLabel(plan)}</span>
          {plan.perSeat ? <span className="ma-tag ma-tag--soft">{teamRangeLabel(plan)}</span> : null}
        </div>
        <h3 id={`plan-${plan.id}`} className="m-0 text-2xl leading-9 font-bold">
          {plan.title}
        </h3>
        {plan.summary ? <p className="m-0 leading-7 text-fg-muted">{plan.summary}</p> : null}
      </div>

      {preview ? <PlanPrice plan={plan} /> : <CouponPlanPrice plan={plan} />}

      {library || labs || aiLine || shown.length > 0 || plan.cardItems.length > 0 ? (
        <ul className="ma-plan__features" aria-label="ماذا تحصل">
          {library ? (
            <li>
              <FeatureIcon name="library" />
              <strong className="pt-1 font-bold">{library}</strong>
            </li>
          ) : null}
          {labs ? (
            <li>
              <FeatureIcon name="flask-conical" />
              <strong className="pt-1 font-bold">{labs}</strong>
            </li>
          ) : null}
          {aiLine ? (
            <li>
              <FeatureIcon name="sparkles" />
              <strong className="pt-1 font-bold">ماستري الذكي</strong>
            </li>
          ) : null}
          {shown.map((feature) => (
            <li key={feature.key}>
              <FeatureIcon name={feature.icon} />
              <span>
                <strong className="font-bold">{feature.title}</strong>
                {feature.value ? <span className="block text-sm text-fg-muted">{feature.value}</span> : null}
              </span>
            </li>
          ))}
          {plan.cardItems.map((item) => (
            <li key={item}>
              <span className="ma-plan__icon">
                <Check aria-hidden="true" />
              </span>
              <span className="pt-1">{item}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="ma-plan__cta flex flex-col gap-2">
        {preview ? <PreviewNotice /> : action ?? (
          <ButtonLink href={plan.href} variant={plan.spotlight ? "primary" : "secondary"} block>
            {plan.audience === "company" ? "ابدأ لفريقك" : `ابدأ ${plan.title}`}
          </ButtonLink>
        )}
        {preview ? null : (
          <ButtonLink href={plan.href} variant="bare" size="sm" block>
            تفاصيل الباقة وكل المزايا
          </ButtonLink>
        )}
      </div>
    </article>
  );
  return plan.spotlight ? <div className="ma-plan-glow h-full">{card}</div> : card;
}
