"use client";

import { ArrowLeft, Library, Sparkles, Target } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";

import { Money } from "@/components/shop/money";
import { AppLink } from "@/components/ui/app-link";
import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { useAutoCoupons, useAutoDiscount } from "@/features/promotions/components/auto-coupons-context";
import { bestAutoCoupon } from "@/features/promotions/model/auto-coupons";
import { cn } from "@/lib/cn";
import { formatCount, formatNumber } from "@/lib/format";
import { trackSubscriptionOffer, type SubscriptionOfferEvent } from "@/lib/observability/behavior";
import { useSubscriberState } from "@/lib/shop/use-active-subscription";
import { useIsOwned } from "@/lib/shop/use-owned-products";
import type { ShopItemKind } from "@/lib/shop/contract";

import { discountedPlans, offerForProduct, skillHref, type LibraryOption, type OfferPlan, type PlanOffer } from "../model/plan-offer";

type Surface = SubscriptionOfferEvent["surface"];

const PROGRAM_FORMS = { one: "برنامج واحد", two: "برنامجان", few: "برامج", many: "برنامجاً" };
const COURSE_FORMS = { one: "دورة واحدة", two: "دورتان", few: "دورات", many: "دورة" };
const MONTH_FORMS = { one: "شهر واحد", two: "شهرين", few: "أشهر", many: "شهراً" };
/** "هذه الدورة", as the subject of the comparison. */
const THIS_PRODUCT: Record<string, string> = { course: "هذه الدورة", diploma: "هذا الدبلوم", package: "هذه الباقة" };

const COUNT_MS = 1100;

/**
 * The library size, counting up once when `run` turns on. The real number is in the HTML; the count is
 * written straight to the node, so it costs no renders, and is skipped under reduced motion.
 */
function CountUp({ value, run }: { value: number; run: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!run || !node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - start) / COUNT_MS));
      node.textContent = formatNumber(Math.max(1, Math.round(value * (1 - (1 - progress) ** 3))));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      node.textContent = formatNumber(value);
    };
  }, [run, value]);
  return (
    <>
      <span className="sr-only">{formatNumber(value)}</span>
      <span ref={ref} aria-hidden="true" className="tabular-nums">
        {formatNumber(value)}
      </span>
    </>
  );
}

function eventOf(surface: Surface, plan: OfferPlan, compared: number): SubscriptionOfferEvent {
  return { surface, planId: plan.id, planSlug: plan.slug, interval: plan.interval, planAmount: plan.amount, comparedAmount: compared };
}

/** True once at least half of the element has been on screen. A copy hidden by CSS never is. */
function useSeen(onSeen: () => void) {
  const ref = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  const callback = useRef(onSeen);
  useEffect(() => {
    callback.current = onSeen;
  });
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        setSeen(true);
        callback.current();
      },
      { threshold: 0.5 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { ref, seen };
}

/** What is being compared, in words: "هذه الدورة", "سلتك", "دورات مسارك". */
export type OfferSubject = {
  surface: Surface;
  /** Tile heading, also used in "بأقل من سعر …". */
  name: string;
  /** Under its price, e.g. "برنامج واحد". */
  detail: string;
  /** How the library contains it, e.g. "ومنها هذه الدورة". */
  included: string;
};

/** Buying on the start side, the plan beside it. */
export function PriceFaceOff({
  buy,
  plan,
}: {
  buy: { name: string; amount: number; detail: string };
  plan: { name: string; perMonth: number; detail: string };
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="flex min-w-0 flex-col gap-1 rounded-control border border-dashed border-line-strong p-3">
        <span className="text-xs leading-5 text-fg-muted">{buy.name}</span>
        <Money amount={buy.amount} className="self-start text-xl font-bold text-fg-muted" />
        <span className="mt-auto text-xs leading-5 text-fg-muted">{buy.detail}</span>
      </div>
      <div className="flex min-w-0 flex-col gap-1 rounded-control border border-accent bg-accent/10 p-3" aria-live="polite">
        <span className="text-xs leading-5 font-bold">{plan.name}</span>
        <span className="flex flex-wrap items-baseline gap-x-1">
          <Money amount={plan.perMonth} className="text-2xl font-bold" />
          <span className="text-xs text-fg-muted">/ شهر</span>
        </span>
        <span className="mt-auto text-xs leading-5">{plan.detail}</span>
      </div>
    </div>
  );
}

function headline(option: LibraryOption, offer: PlanOffer, subject: OfferSubject): ReactNode {
  if (option.cheaper) return `بأقل من سعر ${subject.name} تفتح المكتبة كاملة`;
  if (option.cost === offer.compared) return `بسعر ${subject.name} نفسه تفتح المكتبة كاملة`;
  return (
    <>
      بمعدل <Money amount={option.perMonth} /> شهرياً تفتح المكتبة كاملة
    </>
  );
}

/**
 * "Subscribe instead": the price of what the visitor is buying, face to face with the plan that opens
 * it and the rest of the library. Purely additive: it links to the plan page and never touches the cart.
 */
export function PlanOfferCard({ offer, subject, className }: { offer: PlanOffer; subject: OfferSubject; className?: string }) {
  const id = useId();
  const [picked, setPicked] = useState(0);
  const option = offer.library[picked] ?? offer.library[0];
  const { plan } = option;
  const yearly = plan.interval === "year";
  const { ref, seen } = useSeen(() => trackSubscriptionOffer("viewed", eventOf(subject.surface, plan, offer.compared)));
  const { skill } = offer;

  return (
    // `className` (which may hide the card at a breakpoint) stays off the glow: the kit class sets its own display.
    <div className={className}>
      <div className="ma-plan-glow">
        <section ref={ref} aria-labelledby={`${id}-title`} className="ma-plan ma-plan-offer">
          <div className="flex flex-col gap-1">
            <p className="m-0 flex items-center gap-1.5 text-sm font-bold text-accent">
              <Sparkles aria-hidden="true" className="size-4 fill-none" />
              لحظة قبل أن تدفع!
            </p>
            <h2 id={`${id}-title`} className="m-0 text-lg leading-[1.5] font-bold">
              {headline(option, offer, subject)}
            </h2>
          </div>

          <PriceFaceOff
            buy={{ name: subject.name, amount: offer.compared, detail: subject.detail }}
            plan={{ name: plan.title, perMonth: option.perMonth, detail: subject.included }}
          />

          <p className="m-0 flex items-center gap-3">
            <span className="ma-plan__icon">
              <Library aria-hidden="true" />
            </span>
            {plan.libraryCount ? (
              <span className="leading-6">
                <span className="text-2xl font-bold text-accent">
                  <CountUp value={plan.libraryCount} run={seen} />
                </span>{" "}
                برنامجاً بين دورة ودبلوم وباقة، مفتوحة لك كلها
              </span>
            ) : (
              <span className="leading-6">كل دورات المكتبة ودبلوماتها وباقاتها مفتوحة لك</span>
            )}
          </p>

          {offer.library.length > 1 ? (
            <fieldset className="m-0 grid grid-cols-2 gap-1 rounded-control border border-line bg-surface-alt p-1">
              <legend className="sr-only">مدة الاشتراك</legend>
              {offer.library.map((entry, index) => (
                <label
                  key={entry.plan.id}
                  className={cn(
                    "relative flex min-h-11 cursor-pointer flex-wrap items-center justify-center gap-x-1.5 rounded-control border px-2 text-sm font-bold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent",
                    index === picked ? "border-line-strong bg-surface" : "border-transparent text-fg-muted",
                  )}
                >
                  <input type="radio" name={`${id}-interval`} className="sr-only" checked={index === picked} onChange={() => setPicked(index)} />
                  {entry.plan.interval === "year" ? "سنوي" : "شهري"}
                  {entry.savePercent ? <span className="ma-tag ma-tag--green">وفّر {formatNumber(entry.savePercent)}%</span> : null}
                </label>
              ))}
            </fieldset>
          ) : null}

          {offer.months !== null && offer.months > 1 ? (
            <p className="m-0 text-sm leading-6">
              مدة مسارك {formatCount(offer.months, MONTH_FORMS)}: تدفع <Money amount={option.cost} className="font-bold" /> {yearly ? "للاشتراك السنوي" : "إجمالاً"} بدلاً من{" "}
              <Money amount={offer.compared} />.
            </p>
          ) : null}

          <ButtonLink
            href={routes.subscription(plan.slug)}
            variant="secondary"
            block
            className="gap-2"
            onClick={() => trackSubscriptionOffer("clicked", eventOf(subject.surface, plan, offer.compared))}
          >
            افتح المكتبة كاملة
            <ArrowLeft aria-hidden="true" className="size-5 fill-none" />
          </ButtonLink>

          <p className="m-0 text-xs leading-5 text-fg-muted">
            {yearly ? (
              <>
                يُدفع <Money amount={plan.amount} className="font-bold text-fg" /> {plan.renewalAmount ? <>لأول سنة، ثم <Money amount={plan.renewalAmount} /> كل سنة.</> : "مرة واحدة كل سنة."}{" "}
              </>
            ) : (
              <>
                يُدفع <Money amount={plan.amount} className="font-bold text-fg" /> {plan.renewalAmount ? <>لأول شهر، ثم <Money amount={plan.renewalAmount} /> كل شهر.</> : "كل شهر."}{" "}
              </>
            )}
            يتجدد تلقائياً وتلغيه متى شئت. يبقى وصولك ما دام اشتراكك فعّالاً، أما الشراء الفردي فوصوله لمدة سنة.
          </p>

          {offer.excluded.length > 0 ? (
            <p className="m-0 text-xs leading-5 text-fg-muted">لا يشمل الاشتراك: {offer.excluded.join("، ")}.</p>
          ) : null}

          {skill ? (
            <AppLink
              href={skillHref(skill)}
              onClick={() => trackSubscriptionOffer("clicked", eventOf(subject.surface, skill.plan, offer.compared))}
              className="flex items-center gap-3 border-t border-line pt-3 text-sm leading-6 text-fg no-underline hover:underline"
            >
              <Target aria-hidden="true" className="size-5 shrink-0 fill-none text-accent" />
              <span className="min-w-0 flex-1">
                تفضّل التركيز؟ <strong>{skill.plan.title}</strong>: {formatCount(skill.allowance, COURSE_FORMS)} تختارها بـ <Money amount={skill.plan.amount} className="font-bold" />{" "}
                {skill.plan.renewalAmount ? (skill.plan.interval === "year" ? "لأول سنة" : "لأول شهر") : skill.plan.interval === "year" ? "سنوياً" : "شهرياً"}، أي <Money amount={skill.perCourse} /> للدورة.
              </span>
              <ArrowLeft aria-hidden="true" className="size-4 shrink-0 fill-none" />
            </AppLink>
          ) : null}
        </section>
      </div>
    </div>
  );
}

/** The plans at today's price: with the automatic coupon that covers them. Both sides of the comparison show it. */
export function useDiscountedPlans(plans: readonly OfferPlan[]): readonly OfferPlan[] {
  const coupons = useAutoCoupons();
  return useMemo(
    () =>
      coupons.length === 0
        ? plans
        : discountedPlans(plans, ({ slug, amount }) => {
            const applied = bestAutoCoupon({ type: "subscription", slug, amount, currency: null }, coupons);
            return applied ? { amount: applied.netMinor / 100, lasts: applied.coupon.subscription_duration === "forever" } : null;
          }),
    [plans, coupons],
  );
}

/** The card on a course, diploma or package page. Hidden for owners and subscribers. */
export function ProductPlanOffer({
  kind,
  id,
  amount,
  plans,
  className,
}: {
  kind: ShopItemKind;
  id: number;
  amount: number | null;
  plans: readonly OfferPlan[];
  className?: string;
}) {
  const discounted = useDiscountedPlans(plans);
  const auto = useAutoDiscount(kind, `${kind}-${id}`, amount);
  const offer = offerForProduct({ kind, id, amount: auto ? auto.netMinor / 100 : amount }, discounted);
  const subscriber = useSubscriberState(offer !== null);
  const owned = useIsOwned({ kind, id });
  if (!offer || subscriber !== "none" || owned) return null;
  const name = THIS_PRODUCT[kind] ?? "هذا البرنامج";
  return (
    <PlanOfferCard
      offer={offer}
      subject={{ surface: "product", name, detail: kind === "diploma" ? "وحده، لمدة سنة" : "وحدها، لمدة سنة", included: `${name} وكل المكتبة` }}
      className={className}
    />
  );
}

/** Counted programs for the cart and path tiles: "3 برامج". */
export const programCount = (count: number) => formatCount(count, PROGRAM_FORMS);
