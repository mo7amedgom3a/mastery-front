"use client";

import { QueryClientContext } from "@tanstack/react-query";
import { useContext, useMemo } from "react";

import { QueryProvider } from "@/components/providers/query-provider";
import { useAutoCoupons } from "@/features/promotions/components/auto-coupons-context";
import { AutoDiscountNote } from "@/features/promotions/components/auto-price";
import { bestAutoCoupon, type AutoDiscount } from "@/features/promotions/model/auto-coupons";
import type { SubscriptionQuote } from "@/lib/api/subscriptions";
import { formatMoney } from "@/lib/format";

import { vatLine, PlanPrice } from "./plan-price";
import type { PlanVM } from "../model/plans";
import { usePlanCoupon } from "./plan-coupon";

/**
 * The plan at a coupon's price for the first period (before VAT, like every plan price), with the price it
 * replaces struck through. The plan's own offer badge is dropped: one cart takes one discount, and the coupon
 * already counted the offer price.
 */
function atPrice(plan: PlanVM, net: number, currency?: string): PlanVM {
  if (!Number.isFinite(net) || net >= plan.amount) return plan;
  return {
    ...plan,
    amount: net,
    price: formatMoney(net, currency),
    originalPrice: plan.originalPrice ?? plan.price,
    perMonth: plan.interval === "year" ? formatMoney(Math.round((net / 12) * 100) / 100, currency) : null,
    offer: null,
  };
}

export function withCoupon(plan: PlanVM, applied: SubscriptionQuote | null): PlanVM {
  if (!applied || plan.perSeat) return plan;
  return atPrice(plan, Math.max(0, Number(applied.subtotal) - Number(applied.discount)), applied.currency_code);
}

/** The plan with the automatic coupon taken off. Needs no request: every price on the page shows it from the start. */
export function useAutoPlan(plan: PlanVM): { plan: PlanVM; applied: AutoDiscount | null } {
  const coupons = useAutoCoupons();
  return useMemo(() => {
    // A price per employee can only show what doesn't depend on the team size: a plain percentage.
    const usable = plan.perSeat ? coupons.filter((c) => c.kind === "percent" && !c.max_discount_minor && !c.min_subtotal_minor) : coupons;
    const applied = bestAutoCoupon({ type: "subscription", slug: plan.slug, amount: plan.amount, currency: null }, usable);
    return applied ? { plan: atPrice(plan, applied.netMinor / 100), applied } : { plan, applied: null };
  }, [plan, coupons]);
}

/**
 * `PlanPrice` that follows the visitor's coupon: the automatic one, or one from the announcement bar, `?coupon=`
 * or typed on the plan page when it takes more off.
 * Static pages (the home page, business pages) mount no React Query client: bring one there, or the
 * prerender fails with "No QueryClient set".
 */
export function CouponPlanPrice({ plan }: { plan: PlanVM }) {
  const client = useContext(QueryClientContext);
  return client ? (
    <CouponPlanPriceInner plan={plan} />
  ) : (
    <QueryProvider>
      <CouponPlanPriceInner plan={plan} />
    </QueryProvider>
  );
}

/** What the plan costs once the discount ends; null when it lasts as long as the subscription. */
function RenewalNote({ plan, duration, months }: { plan: PlanVM; duration: string | null | undefined; months: number | null | undefined }) {
  if (duration === "forever") return null;
  const first = duration === "repeating" && months ? `لأول ${months} شهر` : plan.interval === "year" ? "لأول سنة" : "لأول شهر";
  return (
    <p className="m-0 text-sm text-fg-muted">
      {first}، ثم <bdi dir="ltr">{plan.price}</bdi> عند التجديد
    </p>
  );
}

function CouponPlanPriceInner({ plan }: { plan: PlanVM }) {
  const coupon = usePlanCoupon(plan);
  const auto = useAutoPlan(plan);
  const typed = coupon.applied && coupon.applied.coupon_source !== "auto" && !plan.perSeat ? coupon.applied : null;
  if (typed) {
    const shown = withCoupon(plan, typed);
    return (
      <div className="flex flex-col gap-2">
        <PlanPrice plan={shown} />
        {shown !== plan ? (
          <>
            <RenewalNote plan={plan} duration={typed.discount_duration} months={typed.discount_months} />
            <p className="m-0 text-sm font-bold text-accent">
              بعد كوبون <bdi dir="ltr">{typed.coupon_code}</bdi>
            </p>
          </>
        ) : null}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <PlanPrice plan={auto.plan} />
      {auto.applied ? (
        <>
          <RenewalNote plan={plan} duration={auto.applied.coupon.subscription_duration} months={auto.applied.coupon.subscription_months} />
          <AutoDiscountNote applied={auto.applied} />
        </>
      ) : null}
    </div>
  );
}

/** The price cell of the compare-plans table. */
export function ComparisonPrice({ plan: given }: { plan: PlanVM }) {
  const { plan, applied } = useAutoPlan(given);
  return (
    <span className="flex flex-col items-center gap-0.5">
      {applied ? <span className="sr-only">السعر بعد الخصم</span> : null}
      <span dir="ltr" className="font-bold">
        {plan.price}
      </span>
      {applied ? (
        <>
          <span className="sr-only">بدلاً من</span>
          <del dir="ltr" className="text-xs text-fg-muted">
            {plan.originalPrice}
          </del>
        </>
      ) : null}
      {plan.perSeat ? <span className="text-xs text-fg-muted">لكل موظف</span> : null}
      {plan.perMonth ? <span className="text-xs text-fg-muted">{plan.perMonth}</span> : null}
      {plan.taxPercent > 0 ? <span className="text-xs text-fg-muted">{vatLine(plan)}</span> : null}
    </span>
  );
}
