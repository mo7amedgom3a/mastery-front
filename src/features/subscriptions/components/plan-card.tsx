import { Check, Clock } from "lucide-react";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/ui/button";

import { AI_FEATURE_KEY, aiPointsCount, labsLine, libraryLine, offerEndsLabel, planTypeLabel, type PlanVM } from "../model/plans";
import { FeatureIcon } from "./feature-icon";

const PER: Record<PlanVM["interval"], string> = { month: "/ شهرياً", year: "/ سنوياً" };
const EVERY: Record<PlanVM["interval"], string> = { month: "شهرياً", year: "سنوياً" };

/** "لكل موظف / شهرياً + ضريبة القيمة المضافة 14٪": the small line under a per-employee price. */
export function perSeatLine(plan: Pick<PlanVM, "interval" | "taxPercent">): string {
  const vat = vatLine(plan);
  return `لكل موظف / ${EVERY[plan.interval]}${vat ? ` ${vat}` : ""}`;
}

/** "+ ضريبة القيمة المضافة 15٪": prices are shown before VAT, which is added at checkout. Null while there is none. */
export function vatLine(plan: Pick<PlanVM, "taxPercent">): string | null {
  return plan.taxPercent > 0 ? `+ ضريبة القيمة المضافة ${plan.taxPercent}٪` : null;
}

/** "لفرق من 5 إلى 49 موظفاً". */
export function teamRangeLabel(plan: Pick<PlanVM, "minSeats" | "maxSeats">): string {
  return `لفرق من ${plan.minSeats} إلى ${plan.maxSeats} موظفاً`;
}

/**
 * The price block shared by the card, the plan page and the team checkout: offer price, struck list price,
 * offer line. Company plans show the price per employee big, and "per employee / month + VAT" small under it.
 */
export function PlanPrice({ plan }: { plan: PlanVM }) {
  const ends = plan.offer ? offerEndsLabel(plan.offer.endsAt) : null;
  const vat = vatLine(plan);
  return (
    <div className="flex flex-col gap-2">
      <div className="ma-plan__price">
        {plan.originalPrice ? <span className="sr-only">السعر بعد الخصم</span> : null}
        <span dir="ltr" className="ma-plan__amount">
          {plan.price}
        </span>
        {plan.perSeat ? <span className="sr-only">{perSeatLine(plan)}</span> : <span className="text-fg-muted">{PER[plan.interval]}</span>}
        {plan.originalPrice ? (
          <>
            <span className="sr-only">بدلاً من</span>
            <del dir="ltr" className="ma-plan__was">
              {plan.originalPrice}
            </del>
          </>
        ) : null}
      </div>
      {plan.perSeat ? (
        <p aria-hidden="true" className="ma-plan__unit">
          {perSeatLine(plan)}
        </p>
      ) : vat ? (
        <p className="ma-plan__unit">{vat}</p>
      ) : null}
      {plan.perMonth ? (
        <p className="m-0 text-sm text-fg-muted">
          أي <span dir="ltr">{plan.perMonth}</span> {plan.perSeat ? "لكل موظف " : ""}شهرياً، تُدفع مرة واحدة في السنة
        </p>
      ) : null}
      {plan.offer ? (
        <p className="m-0 flex flex-wrap items-center gap-2 text-sm font-bold">
          <span className="ma-tag ma-tag--coral">
            {plan.offer.label} · وفّر {plan.offer.percent}٪
          </span>
          {ends ? (
            <span className="inline-flex items-center gap-1 font-normal text-fg-muted">
              <Clock aria-hidden="true" className="size-4 fill-none" />
              ينتهي العرض في {ends}
            </span>
          ) : null}
        </p>
      ) : null}
    </div>
  );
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
  const library = libraryLine(plan);
  const labs = labsLine(plan.labs);
  const aiPoints = aiPointsCount(plan);
  // These lines are drawn from the plan itself, so the catalog features saying the same are skipped.
  const features = plan.features.filter(
    (f) => !(library && f.key === "full_library") && !(labs && f.icon === "flask-conical") && !(aiPoints && f.key === AI_FEATURE_KEY),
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

      <PlanPrice plan={plan} />

      {library || labs || aiPoints || shown.length > 0 || plan.cardItems.length > 0 ? (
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
          {aiPoints ? (
            <li>
              <FeatureIcon name="sparkles" />
              <span>
                <strong className="font-bold">ماستري الذكي</strong>
                <span className="block text-sm text-fg-muted">{aiPoints}</span>
              </span>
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
