"use client";

import { BadgePercent, CheckCircle2, Clock, LoaderCircle, ShoppingCart, Ticket } from "lucide-react";
import { useState } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { siteConfig } from "@/config/site";
import { PlanOfferCard, programCount, useDiscountedPlans } from "@/features/subscriptions/components/plan-offer-card";
import { offerForPath, type OfferPlan } from "@/features/subscriptions/model/plan-offer";
import type { LearningPath } from "@/lib/api/learning-paths";
import { cn } from "@/lib/cn";
import { formatCount, formatDate, formatMoney, formatNumber } from "@/lib/format";
import { useSubscriberState } from "@/lib/shop/use-active-subscription";

import { COURSE_FORMS, ITEM_FORMS, isDone, needsBuying, type Stage } from "../../model/path";
import { isRunning } from "../../model/status";
import type { PathActions } from "../../model/use-path-actions";
import { money, PriceLine } from "../../ui/price-line";

const CONSULTATION_FORMS = { one: "استشارة واحدة", two: "استشارتان", few: "استشارات", many: "استشارة" } as const;
const SCOPE_NOTE = "يسري الخصم على منتجات هذا المسار فقط، ولا يشمل جلسات الاستشارة.";

/** The student's personal discount, so a plan never claims to save more than it does. */
function ownDiscountPercent(path: LearningPath): number {
  return path.pricing.needs_review ? 0 : path.pricing.discount_percent;
}

/** The subscription plan the planner chose to fund the path: subscribe, then add the path's courses in one click. */
function PlanBox({ path, actions }: { path: LearningPath; actions: PathActions }) {
  const plan = path.subscription_plan;
  if (!plan) return null;
  const perMonth = plan.billing_interval === "year" ? "شهريًا (يُدفع سنويًا)" : "شهريًا";
  return (
    <div className="flex flex-col gap-2 rounded-panel border border-accent/60 bg-accent/5 p-3 text-sm leading-6">
      <span className="flex items-center gap-2 font-bold">
        <Ticket aria-hidden="true" className="size-4 fill-none text-accent" />
        اشتراك «{plan.title}»
      </span>
      <span>
        يغطي <strong>{formatCount(plan.covered_count, COURSE_FORMS)}</strong> من دورات المسار مقابل{" "}
        <bdi dir="ltr" className="font-bold">
          {formatMoney(plan.monthly_price, plan.currency_code)}
        </bdi>{" "}
        {perMonth}
      </span>
      {plan.subscribed ? (
        plan.pending_count > 0 && isRunning(path.status) ? (
          <Button size="sm" onClick={() => actions.planCourses.mutate(path.path_id)} disabled={actions.busy}>
            {actions.planCourses.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <CheckCircle2 aria-hidden="true" className="size-4" />}
            أضف دورات المسار إلى اشتراكي
          </Button>
        ) : (
          <span className="flex items-center gap-2 text-green">
            <CheckCircle2 aria-hidden="true" className="size-4" />
            دورات المسار ضمن اشتراكك
          </span>
        )
      ) : (
        <ButtonLink href={routes.subscriptionForPath(plan.slug, path.path_id)} size="sm">
          اشترك في الخطة
        </ButtonLink>
      )}
    </div>
  );
}

/** «ماستري بلس» instead of buying: shown when a library plan costs less than the rest of the path. */
function MasteryPlusCard({ path, plans }: { path: LearningPath; plans: readonly OfferPlan[] }) {
  const discounted = useDiscountedPlans(plans);
  const open = path.status !== "completed" && path.status !== "archived" && !path.subscription_plan && path.currency_code.toUpperCase() === siteConfig.currency;
  const offer = open
    ? offerForPath(
        path.steps
          .filter((step) => needsBuying(step))
          .map((step) => ({
            productType: step.product_type ?? null,
            slug: step.product_slug ?? null,
            amount: step.list_price ?? null,
            start: step.target_start ?? null,
            end: step.target_end ?? null,
          })),
        ownDiscountPercent(path),
        discounted,
      )
    : null;
  const subscriber = useSubscriberState(offer !== null);
  if (!offer || subscriber !== "none") return null;
  return (
    <PlanOfferCard
      offer={offer}
      subject={{ surface: "learning_path", name: "برامج مسارك", detail: programCount(offer.coveredCount), included: "برامج مسارك وكل المكتبة" }}
    />
  );
}

function OfferNote({ path }: { path: LearningPath }) {
  const { offer } = path;
  if (offer?.status === "active" || offer?.status === "redeemed") {
    return (
      <div className="flex flex-col gap-1 rounded-panel border border-green bg-green/5 p-3 text-sm">
        <span className="flex items-center gap-2 font-bold">
          <BadgePercent aria-hidden="true" className="size-4 fill-none text-green" />
          خصم شخصي <bdi dir="ltr">{formatNumber(offer.discount_percent)}%</bdi>
        </span>
        {offer.coupon_code ? (
          <span>
            الكود: <bdi dir="ltr" className="font-mono font-bold">{offer.coupon_code}</bdi>
            {offer.status === "redeemed" ? " · تم استخدامه" : ""}
          </span>
        ) : null}
        {offer.expires_at && offer.status === "active" ? <span className="text-fg-muted">صالح حتى {formatDate(offer.expires_at)}</span> : null}
        <span className="text-xs leading-5 text-fg-muted">{SCOPE_NOTE}</span>
      </div>
    );
  }
  if (offer?.status === "pending_approval") {
    return (
      <p className="m-0 flex items-center gap-2 rounded-panel border border-line p-3 text-sm">
        <Clock aria-hidden="true" className="size-4 shrink-0 fill-none text-accent" />
        عرضك الخاص قيد المراجعة، وسنرسل لك إشعارًا فور اعتماده.
      </p>
    );
  }
  return null;
}

/**
 * The one cost block: what the path costs, what the student still needs to buy, and one way to add it to
 * the cart. Starting the path is free; buying is separate. Mastery Plus is offered next to it.
 */
export function PurchaseSummary({
  path,
  stages,
  actions,
  offerPlans,
  className,
}: {
  path: LearningPath;
  stages: readonly Stage[];
  actions: PathActions;
  offerPlans: readonly OfferPlan[];
  className?: string;
}) {
  const { pricing } = path;
  const currentStage = stages.find((stage) => stage.status === "current")?.phase ?? stages[0]?.phase ?? 1;
  const lastStage = stages.at(-1)?.phase ?? currentStage;
  const toBuyNow = path.steps.filter((step) => needsBuying(step) && step.phase <= currentStage && step.kind !== "consultation").length;
  const [scope, setScope] = useState<"stage" | "path">(toBuyNow > 0 ? "stage" : "path");
  const canBuy = isRunning(path.status) && pricing.to_buy_count > 0;
  const finished = path.steps.every((step) => !step.included || isDone(step));

  return (
    <section aria-labelledby={`lp-cost-${path.path_id}`} className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4">
        <h2 id={`lp-cost-${path.path_id}`} className="m-0 text-base font-bold">
          تكلفة المسار
        </h2>
        <PriceLine pricing={pricing} currency={path.currency_code} />
        {pricing.to_buy_count > 0 || pricing.consultations_count > 0 ? (
          <p className="m-0 flex items-center gap-2 rounded-photo bg-(--fill-soft) px-3 py-2 text-sm">
            <ShoppingCart aria-hidden="true" className="size-4 shrink-0 fill-none text-accent" />
            <span>
              تحتاج لشراء:{" "}
              {[
                pricing.to_buy_count > 0 ? (
                  <span key="items">
                    <strong>{formatCount(pricing.to_buy_count, ITEM_FORMS)}</strong> · {money(pricing.to_buy_total, path.currency_code)}
                  </span>
                ) : null,
                pricing.consultations_count > 0 ? (
                  <span key="consultations">
                    <strong>{formatCount(pricing.consultations_count, CONSULTATION_FORMS)}</strong> · {money(pricing.consultations_total, path.currency_code)}
                  </span>
                ) : null,
              ]
                .filter(Boolean)
                .flatMap((part, index) => (index > 0 ? ["، و", part] : [part]))}
            </span>
          </p>
        ) : finished ? null : (
          <p className="m-0 text-sm text-green">لا تحتاج لشراء شيء: كل خطوات المسار متاحة لك.</p>
        )}
        {canBuy ? (
          <div className="flex flex-col gap-2">
            {toBuyNow > 0 && currentStage < lastStage ? (
              <fieldset className="m-0 flex flex-wrap gap-x-4 gap-y-1 border-0 p-0 text-sm">
                <legend className="sr-only">ماذا تضيف إلى السلة؟</legend>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input type="radio" name={`lp-scope-${path.path_id}`} checked={scope === "stage"} onChange={() => setScope("stage")} className="accent-(--accent)" />
                  المرحلة الحالية
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input type="radio" name={`lp-scope-${path.path_id}`} checked={scope === "path"} onChange={() => setScope("path")} className="accent-(--accent)" />
                  المسار كاملًا
                </label>
              </fieldset>
            ) : null}
            <Button block disabled={actions.busy} onClick={() => actions.cart.mutate({ pathId: path.path_id, phase: scope === "stage" && toBuyNow > 0 ? currentStage : lastStage })}>
              {actions.cart.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <ShoppingCart aria-hidden="true" className="size-4 fill-none" />}
              أضف إلى السلة
            </Button>
          </div>
        ) : path.status === "proposed" && pricing.to_buy_count > 0 ? (
          <p className="m-0 text-xs leading-5 text-fg-muted">بدء المسار مجاني. بعد البدء تضيف ما تحتاجه إلى السلة متى شئت.</p>
        ) : null}
      </div>
      <OfferNote path={path} />
      <PlanBox path={path} actions={actions} />
      <MasteryPlusCard path={path} plans={offerPlans} />
    </section>
  );
}
