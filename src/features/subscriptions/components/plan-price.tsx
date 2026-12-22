import { Clock } from "lucide-react";

import { offerEndsLabel, type PlanVM } from "../model/plans";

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
