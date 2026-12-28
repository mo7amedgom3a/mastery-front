"use client";

import { ArrowLeft, Info, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { useStartCheckout } from "@/features/checkout/api/use-start-checkout";
import { CheckoutRedirectOverlay } from "@/features/checkout/components/checkout-redirect-overlay";
import { GiftButton } from "@/features/gifts/components/gift-button";
import { formatMoney } from "@/lib/format";

import type { PlanVM } from "../model/plans";
import { parsePicks } from "../model/plan-offer";
import { clampSeats } from "../model/quote";
import { PlanCoupon, usePlanCoupon } from "./plan-coupon";
import { PrepaidDialog } from "./prepaid-dialog";
import { useTeamCheckoutStore } from "../model/team-checkout-store";
import { PreviewNotice, teamRangeLabel } from "./plan-card";

/**
 * Subscribe call to action on a plan page. Individuals go straight to Stripe; company plans pick a team
 * size here (with the live total) and continue to the team checkout: details, then review, then Stripe.
 * `preview` (admin live preview) shows a notice instead of starting checkout.
 */
export function SubscribePanel({ plan, preview = false }: { plan: PlanVM; preview?: boolean }) {
  if (plan.perSeat) return <TeamStart plan={plan} preview={preview} />;
  return <IndividualSubscribe plan={plan} preview={preview} />;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Where checkout returns after paying: the learning path that recommended this plan (`?from_path=`), or
 * "my subscription", which picks the courses the visitor came for (`?pick=`, Choose-X plans).
 */
function returnAfterPaying(plan: PlanVM): string | null {
  const params = new URLSearchParams(window.location.search);
  const pathId = params.get("from_path");
  if (pathId && UUID_RE.test(pathId)) return routes.studentLearningPathAfterPlan(pathId);
  const picks = plan.planType === "choose_x" ? parsePicks(params.get("pick")) : [];
  return picks.length > 0 ? routes.studentSubscriptionPicking(picks) : null;
}

function IndividualSubscribe({ plan, preview }: { plan: PlanVM; preview: boolean }) {
  const checkout = useStartCheckout();
  const coupon = usePlanCoupon(plan, { beforePaying: true });
  const [prepaidOpen, setPrepaidOpen] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      {preview ? (
        <PreviewNotice />
      ) : (
        <Button
          variant="primary"
          size="lg"
          block
          onClick={() => void checkout.start({ mode: "subscription", planId: plan.id, couponCode: coupon.appliedCode, returnTo: returnAfterPaying(plan) })}
          disabled={checkout.busy || coupon.checking}
          className={checkout.busy ? "is-loading" : undefined}
        >
          اشترك الآن
          {coupon.applied ? (
            <span dir="ltr">&nbsp;{formatMoney(Number(coupon.applied.total), coupon.applied.currency_code)}</span>
          ) : plan.offer ? (
            <span dir="ltr">&nbsp;{plan.price}</span>
          ) : null}
        </Button>
      )}

      {preview ? null : <PlanCoupon state={coupon} />}

      {!preview && plan.prepaidYears.length > 0 ? (
        <div className="flex flex-col gap-2">
          <Button
            variant="soft"
            block
            disabled={checkout.busy}
            onClick={() => {
              checkout.clearError();
              setPrepaidOpen(true);
            }}
          >
            ادفع مقدماً أو بالتقسيط
          </Button>
          <p className="m-0 text-sm leading-6 text-fg-muted">{plan.prepaidYears.length > 1 ? "سنة أو أكثر" : "سنة واحدة"} بالبطاقة أو تمارا، دون تجديد تلقائي.</p>
        </div>
      ) : null}

      {checkout.error && !prepaidOpen ? (
        <div className="ma-alert ma-alert--warning" role="alert">
          <Info aria-hidden="true" className="fill-none" />
          <div>
            <p className="ma-alert__text">{checkout.error}</p>
          </div>
        </div>
      ) : null}

      <p className="m-0 flex items-start gap-2 text-sm leading-6 text-fg-muted">
        <Lock aria-hidden="true" className="mt-1 size-4 shrink-0 fill-none" />
        «اشترك الآن» دفع آمن بالبطاقة عبر Stripe. يتجدد الاشتراك تلقائياً {plan.interval === "year" ? "كل سنة" : "كل شهر"} ويمكنك إلغاؤه متى شئت.
      </p>
      {preview ? null : <GiftButton what={{ kind: "plan", plan }} />}
      {prepaidOpen ? (
        <PrepaidDialog plan={plan} years={plan.prepaidYears} checkout={checkout} onClose={() => setPrepaidOpen(false)} returnTo={returnAfterPaying(plan)} />
      ) : (
        <CheckoutRedirectOverlay phase={checkout.phase} checkoutUrl={checkout.checkoutUrl} onCancel={checkout.cancel} preparingText="جارٍ تجهيز اشتراكك…" />
      )}
    </div>
  );
}

function TeamStart({ plan, preview }: { plan: PlanVM; preview: boolean }) {
  const router = useRouter();

  const start = () => {
    const store = useTeamCheckoutStore.getState();
    store.start(plan.slug, clampSeats(plan, Math.max(plan.minSeats, 10)));
    store.setDirection(1);
    router.push(routes.subscriptionTeam(plan.slug, "details"));
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-sm leading-6 text-fg-muted">
        {teamRangeLabel(plan)}. تختار عدد الموظفين وترى الإجمالي قبل الدفع.
      </p>
      {preview ? (
        <PreviewNotice />
      ) : (
        <Button variant="primary" size="lg" block className="gap-2" onClick={start}>
          اشترك الآن
          <ArrowLeft aria-hidden="true" className="size-5 fill-none" />
        </Button>
      )}
      <ol className="m-0 flex list-none flex-col gap-2 p-0 text-sm leading-6 text-fg-muted">
        <li>١. بيانات الشركة والمسؤول عن الاشتراك</li>
        <li>٢. عدد الموظفين ومراجعة السعر النهائي</li>
        <li className="flex items-start gap-2">
          <Lock aria-hidden="true" className="mt-1 size-4 shrink-0 fill-none" />
          ٣. الدفع الآمن عبر Stripe. لا رسوم مخفية.
        </li>
      </ol>
    </div>
  );
}
