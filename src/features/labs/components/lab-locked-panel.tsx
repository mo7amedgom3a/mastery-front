"use client";

import { Check, Clock, FlaskConical, Lock, LogIn } from "lucide-react";

import { AppLink } from "@/components/ui/app-link";
import { brandBg } from "@/components/ui/brand-colors";
import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { useAutoDiscount } from "@/features/promotions/components/auto-coupons-context";
import { formatMoney } from "@/lib/format";
import { useLabPicks } from "@/features/subscriptions/model/use-lab-picks";
import { cn } from "@/lib/cn";

import type { LabAccess, LabUnlockPlanRef, LiveLabRuntime } from "../api/contract";
import { FREE_LAB_SLUG, FREE_LAB_TITLE, UNLOCK_MODE_LABELS, unlockPlanPrice } from "../model/access";
import { skillLabels } from "../model/types";
import { LabPanel, Pill } from "./bits";

/**
 * `/labs/{slug}` for a lab the learner can't run yet: the card and briefing (the API strips the
 * scenario content), the plans that open it, and the way in (subscribe, sign in, or the free lab).
 */
export function LabLockedPanel({ runtime, access }: { runtime: LiveLabRuntime; access: LabAccess }) {
  const { card, definition } = runtime;
  const signIn = access.reason === "sign_in_required";
  // Company plans are sold on the B2B landing; the paywall offers what an individual can buy here.
  const plans = access.unlock_plans.filter((plan) => plan.audience_type !== "company");
  const subscribeHref = routes.subscriptionsForLab(card.slug);
  const picks = useLabPicks();
  // A subscriber with a pick left opens the lab from their subscription; there is nothing to buy.
  const toPick = picks.pickable.has(card.slug);
  const isFreeLab = card.slug === FREE_LAB_SLUG;

  return (
    <div className="ma-container flex flex-col gap-6 py-8 md:py-12" dir="rtl">
      <header className={cn("flex flex-col gap-2 rounded-panel p-6 text-ink", brandBg[card.color] ?? "bg-surface-alt")}>
        <span className="flex flex-wrap items-center gap-2 text-[13px] font-semibold">
          {card.category_name}
          <span className="inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-0.5 text-[12px] font-bold text-white">
            <Lock className="size-3.5" aria-hidden /> ضمن الاشتراك
          </span>
        </span>
        <h1 className="m-0 text-2xl leading-10 font-bold md:text-3xl">{card.title}</h1>
        <p className="m-0 max-w-[62ch] text-sm leading-7">{card.tagline}</p>
        <div className="flex flex-wrap gap-1.5">
          <Pill className="bg-surface/70">
            <Clock className="size-3.5" aria-hidden /> {card.minutes} د
          </Pill>
          <Pill className="bg-surface/70">{card.difficulty}</Pill>
          {card.skills.slice(0, 3).map((skill) => (
            <Pill key={skill} className="bg-surface/70">
              {skillLabels[skill] ?? skill}
            </Pill>
          ))}
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <LabPanel title="إحاطة المعمل" subtitle="ما ستعيشه داخل المحاكاة بعد فتح المعمل.">
          {definition.role ? (
            <p className="m-0 text-sm leading-7">
              <strong>دورك: </strong>
              {definition.role}
            </p>
          ) : null}
          {definition.scenario ? <p className="m-0 text-sm leading-7 text-fg-muted">{definition.scenario}</p> : null}
          {definition.targets.length ? (
            <div className="flex flex-col gap-2">
              <h3 className="m-0 text-sm font-bold">أهدافك</h3>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {definition.targets.map((target) => (
                  <li key={target} className="flex items-start gap-2 text-sm leading-6">
                    <Check className="mt-1 size-4 shrink-0 text-accent" aria-hidden />
                    {target}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </LabPanel>

        <aside aria-label="افتح المعمل" className="lg:sticky lg:top-[calc(var(--header-h)+1.5rem)]">
          <div className="ma-plan">
            <div className="flex flex-col gap-2">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-surface-alt px-3 py-1 text-[13px] font-bold">
                <Lock className="size-4" aria-hidden /> المعمل مقفل
              </span>
              <h2 className="m-0 text-xl leading-8 font-bold">{toPick ? "افتح المعمل من اشتراكك" : "افتح المعمل باشتراك"}</h2>
              <p className="m-0 text-sm leading-6 text-fg-muted">
                {toPick ? `هذا المعمل متاح في اشتراكك، ومتبقٍ لك ${picks.remaining} من ${picks.allowance} اختيارات. اختره لتبدأ المحاكاة.` : signIn ? "سجّل دخولك لنعرف إن كان اشتراكك يفتح هذا المعمل، أو اشترك في خطة تفتحه." : "هذا المعمل ضمن خطط الاشتراك. اشترك في خطة تفتحه لتبدأ المحاكاة."}
              </p>
            </div>

            {!toPick && plans.length ? (
              <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="الخطط التي تفتح المعمل">
                {plans.map((plan) => (
                  <li key={plan.plan_id}>
                    <AppLink href={routes.subscription(plan.slug)} className="flex flex-col gap-1 rounded-panel border border-line p-3 text-fg no-underline hover:border-accent focus-visible:ring-2 focus-visible:ring-focus/40">
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="text-sm">{plan.title}</strong>
                        <span className="ma-tag ma-tag--soft">{UNLOCK_MODE_LABELS[plan.access_mode]}</span>
                      </span>
                      <UnlockPrice plan={plan} />
                    </AppLink>
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="flex flex-col gap-2">
              <ButtonLink href={toPick ? routes.studentSubscription : subscribeHref} variant="primary" size="lg" block>
                {toPick ? "اختر المعمل من اشتراكك" : "اشترك لفتح المعمل"}
              </ButtonLink>
              {signIn ? (
                <ButtonLink href={routes.loginThen(routes.lab(card.slug))} variant="soft" block className="gap-2">
                  <LogIn className="size-4" aria-hidden /> سجّل الدخول
                </ButtonLink>
              ) : null}
              {isFreeLab ? null : (
                <ButtonLink href={routes.lab(FREE_LAB_SLUG)} variant="bare" size="sm" block className="gap-2">
                  <FlaskConical className="size-4" aria-hidden /> جرّب المعمل المجاني «{FREE_LAB_TITLE}»
                </ButtonLink>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

/** The plan's price, with the automatic coupon that covers it. */
function UnlockPrice({ plan }: { plan: LabUnlockPlanRef }) {
  const auto = useAutoDiscount("subscription", plan.slug, Number(plan.price) || null);
  return (
    <span dir="ltr" className="flex flex-wrap items-baseline gap-x-2 text-sm font-bold tabular-nums">
      {unlockPlanPrice(auto ? { ...plan, price: String(auto.netMinor / 100) } : plan)}
      {auto ? <del className="font-normal text-fg-muted">{formatMoney(Number(plan.price), plan.currency_code || undefined)}</del> : null}
    </span>
  );
}
