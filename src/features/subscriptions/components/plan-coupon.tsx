"use client";

import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { useCheckoutIncentives } from "@/features/checkout/model/incentives-store";
import { useAutoDiscount } from "@/features/promotions/components/auto-coupons-context";
import { CouponBox, couponProblem } from "@/features/promotions/components/coupon-box";
import { quoteSubscription, type SubscriptionQuote } from "@/lib/api/subscriptions";
import { useAuthStore } from "@/lib/auth/store";
import { formatMoney } from "@/lib/format";

import type { PlanVM } from "../model/plans";

function durationText(quote: SubscriptionQuote): string {
  // Several years in one payment: the coupon covers the first year, or all of them.
  if (quote.prepaid_years) return quote.prepaid_years === 1 ? "" : quote.discount_duration === "forever" ? "على كل السنوات" : "على السنة الأولى";
  if (quote.discount_duration === "forever") return "على كل التجديدات";
  if (quote.discount_duration === "repeating" && quote.discount_months) return `لمدة ${quote.discount_months} شهر`;
  return "على أول فترة";
}

/**
 * The plan's coupon: one that applies by itself, or one carried from the announcement bar (or `?coupon=`) or
 * typed here. `/subscriptions/quote` picks the better one, for guests too. `appliedCode` is the code checkout may
 * send, so a coupon that doesn't cover subscriptions never blocks the payment.
 * `years`: paid at once for this many years; the quote then always runs, since it is the price to show.
 * `always`: ask for the price even without a coupon, for the pay window's total.
 * `beforePaying`: also ask for the automatic coupon; a list of plan cards works its price out by itself.
 */
export function usePlanCoupon(plan: Pick<PlanVM, "id" | "slug" | "amount">, { seatCount, years, beforePaying = false, always = false }: { seatCount?: number; years?: number; beforePaying?: boolean; always?: boolean } = {}) {
  const code = useCheckoutIncentives((state) => state.couponCode);
  const authStatus = useAuthStore((state) => state.status);
  const signedIn = authStatus === "authenticated";
  const auto = useAutoDiscount("subscription", plan.slug, plan.amount * (seatCount ?? 1));
  const wanted = Boolean(code) || (beforePaying && auto !== null);
  const priced = wanted || always || years !== undefined;
  // Company plans are priced for the chosen team size, so another size is another quote.
  const quote = useQuery({
    queryKey: ["subscriptions", "quote", plan.id, code, seatCount ?? null, years ?? null, signedIn],
    queryFn: () => quoteSubscription({ plan_id: plan.id, coupon_code: code, ...(seatCount ? { seat_count: seatCount } : {}), ...(years ? { prepaid_years: years } : {}) }),
    enabled: priced && authStatus !== "loading",
    staleTime: 60_000,
  });
  const applied = wanted && quote.data?.coupon_status === "applied" ? quote.data : null;
  // While the quote runs, checkout waits: starting it now would charge the full price.
  const checking = priced && quote.isPending;
  // No answer: send the coupon the price on screen shows. Checkout checks it, and refuses rather than charge more.
  const fallback = wanted && quote.isError ? (auto?.coupon.code ?? null) : null;
  return { code, quote, applied, auto, checking, appliedCode: applied?.coupon_code ?? fallback };
}

/**
 * `oneTime`: a gifted plan, paid once: no first period, no renewal price.
 * `compact`: one line for the discount and the input behind a link (see `CouponBox`).
 * `discount`: what it takes off when another quote prices the plan (installments, in their own currency).
 */
export function PlanCoupon({ state, oneTime = false, compact = false, discount }: { state: ReturnType<typeof usePlanCoupon>; oneTime?: boolean; compact?: boolean; discount?: ReactNode }) {
  const { code, quote, applied, checking } = state;
  const setCoupon = useCheckoutIncentives((s) => s.setCoupon);
  const money = (amount: string) => (
    <bdi dir="ltr" className="font-semibold text-fg">
      {formatMoney(Number(amount), applied?.currency_code)}
    </bdi>
  );
  const status = quote.data?.requested_status ?? quote.data?.coupon_status;
  const message = !code
    ? null
    : checking
      ? "جارٍ التحقق من الكوبون…"
      : quote.isError
        ? "تعذّر التحقق من الكوبون الآن، فلن يُطبَّق عند الدفع. أعد المحاولة بعد قليل."
        : status !== "applied"
          ? couponProblem(status, "هذا الكوبون لا يشمل الاشتراكات.")
          : null;
  return (
    <CouponBox
      code={code}
      message={message}
      compact={compact}
      onApply={setCoupon}
      onRemove={() => setCoupon(null)}
      applied={
        applied?.coupon_code
          ? {
              code: applied.coupon_code,
              auto: applied.coupon_source === "auto",
              discount: (
                <>
                  {discount ?? money(applied.discount)} {oneTime ? null : durationText(applied)}
                </>
              ),
              detail: oneTime || applied.prepaid_years ? undefined : (
                <>
                  تدفع الآن {money(applied.total)}
                  {applied.renewal_total !== applied.total ? <> ثم {money(applied.renewal_total)} عند التجديد</> : null}
                </>
              ),
            }
          : null
      }
    />
  );
}
