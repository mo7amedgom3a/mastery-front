"use client";

import { QueryClientContext } from "@tanstack/react-query";
import { useContext } from "react";

import { QueryProvider } from "@/components/providers/query-provider";
import { formatMoney } from "@/lib/format";
import type { SubscriptionQuote } from "@/lib/api/subscriptions";

import type { PlanVM } from "../model/plans";
import { usePlanCoupon } from "./plan-coupon";
import { PlanPrice } from "./plan-price";

/**
 * The plan with a coupon the quote applied: the price Stripe charges for the first period (before VAT,
 * like every plan price), with the price it replaces struck through. The plan's own offer badge is dropped:
 * one cart takes one discount, and the quote already counted the offer price.
 */
export function withCoupon(plan: PlanVM, applied: SubscriptionQuote | null): PlanVM {
  if (!applied || plan.perSeat) return plan;
  const net = Math.max(0, Number(applied.subtotal) - Number(applied.discount));
  if (!Number.isFinite(net) || net >= plan.amount) return plan;
  return {
    ...plan,
    amount: net,
    price: formatMoney(net, applied.currency_code),
    originalPrice: plan.originalPrice ?? plan.price,
    perMonth: plan.interval === "year" ? formatMoney(Math.round((net / 12) * 100) / 100, applied.currency_code) : null,
    offer: null,
  };
}

/**
 * `PlanPrice` that follows the visitor's coupon (announcement bar, `?coupon=` or typed on the plan page).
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

function CouponPlanPriceInner({ plan }: { plan: PlanVM }) {
  const coupon = usePlanCoupon(plan.id);
  const shown = withCoupon(plan, plan.perSeat ? null : coupon.applied);
  return (
    <div className="flex flex-col gap-2">
      <PlanPrice plan={shown} />
      {shown !== plan ? (
        <p className="m-0 text-sm font-bold text-accent">
          بعد كوبون{" "}
          <bdi dir="ltr">{coupon.appliedCode}</bdi>
        </p>
      ) : null}
    </div>
  );
}
