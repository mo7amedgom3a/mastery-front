"use client";

import {
  BadgePercent,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock,
  Lightbulb,
  LoaderCircle,
  Minus,
  Plus,
  RotateCcw,
  ShoppingCart,
  Sparkles,
  Ticket,
  Wallet,
} from "lucide-react";
import { animate, AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { siteConfig } from "@/config/site";
import { PlanOfferCard, PriceFaceOff, programCount } from "@/features/subscriptions/components/plan-offer-card";
import { offerForPath, pathMonths, type OfferPlan } from "@/features/subscriptions/model/plan-offer";
import type { LearningPath } from "@/lib/api/learning-paths";
import { cn } from "@/lib/cn";
import { formatCalendarDate, formatCount, formatDate, formatMoney, formatNumber } from "@/lib/format";

import { useSubscriberState } from "@/lib/shop/use-active-subscription";

import { isFinished } from "../model/schedule";
import { HOUR_FORMS, INSIGHT_KIND_LABELS, insightRank, PATH_STATUS_LABELS } from "../model/labels";

const EASE = [0.22, 1, 0.36, 1] as const;
const MONTH_FORMS = {
  one: "شهر واحد",
  two: "شهران",
  few: "أشهر",
  many: "شهرًا",
} as const;
const SCOPE_NOTE = "يسري الخصم على منتجات هذا المسار فقط، ولا يشمل أي منتج آخر في سلتك ولا جلسات الاستشارة.";

export type RailActions = {
  busy: "accept" | "cart" | "archive" | "plan" | null;
  locked: boolean;
  /** The first phase with something left to buy, or null. */
  buyPhase: number | null;
  onAccept: () => void;
  onBuyPhase: (phase: number) => void;
  /** Opens the planner chat, with `draft` typed in when given. */
  onReplan: (draft?: string) => void;
  onArchive: () => void;
  onAddPlanCourses: () => void;
};

export type WhatIf = {
  hours: number | null;
  budget: number | null;
  setHours: (hours: number) => void;
  setBudget: (budget: number) => void;
  reset: () => void;
  /** Finish date at the saved pace, and at the previewed one. */
  savedFinish: string | null;
  previewFinish: string | null;
  /** Months of the (previewed) budget the remaining cost needs. */
  months: number | null;
};

/** Money without the ".00" foreign formatters add, so it fits a stepper tile. */
function wholeMoney(amount: number, currency: string): string {
  return formatMoney(Math.round(amount), currency).replace(/[.,]00(?=\D*$)/, "");
}

/** A number that glides to its new value, without a React render per frame. */
function AnimatedValue({ value, format, className }: { value: number; format: (n: number) => string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  const formatRef = useRef(format);
  useLayoutEffect(() => {
    formatRef.current = format;
  });

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const from = shown.current;
    if (from === value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      shown.current = value;
      node.textContent = formatRef.current(value);
      return;
    }
    const controls = animate(from, value, {
      duration: 0.7,
      ease: EASE,
      onUpdate: (n) => {
        shown.current = n;
        node.textContent = formatRef.current(n);
      },
    });
    return () => controls.stop();
  }, [value]);

  return (
    <bdi ref={ref} dir="ltr" className={cn("tabular-nums", className)}>
      {format(value)}
    </bdi>
  );
}

/** Progress as a ring: the arc draws to the student's percentage. */
function RadialGauge({ percent, label }: { percent: number; label: string }) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={clamped} aria-valuemin={0} aria-valuemax={100} className="relative size-24 shrink-0">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r="42" fill="none" strokeWidth="9" className="stroke-surface-alt" />
        <motion.circle
          cx="50"
          cy="50"
          r="42"
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          className="stroke-accent"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: clamped / 100 }}
          transition={{ duration: 1.2, ease: EASE, delay: 0.15 }}
          style={{ opacity: clamped === 0 ? 0 : 1 }}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-xl font-bold">
        <AnimatedValue value={clamped} format={(n) => `${formatNumber(Math.round(n))}%`} />
      </span>
    </div>
  );
}

function Stepper({
  label,
  value,
  display,
  onChange,
  step,
  min,
  max,
}: {
  label: string;
  value: number;
  display: ReactNode;
  onChange: (value: number) => void;
  step: number;
  min: number;
  max: number;
}) {
  return (
    <div className="flex items-center justify-between gap-1" role="group" aria-label={label}>
      <button
        type="button"
        aria-label={`زيادة ${label}`}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + step))}
        className="grid size-7 cursor-pointer place-items-center rounded-full border border-line transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus aria-hidden="true" className="size-3.5" />
      </button>
      <output aria-live="polite" className="min-w-0 truncate text-center text-[clamp(0.875rem,2.4vw,1.125rem)] leading-tight font-bold lg:text-base xl:text-lg">
        {display}
      </output>
      <button
        type="button"
        aria-label={`إنقاص ${label}`}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - step))}
        className="grid size-7 cursor-pointer place-items-center rounded-full border border-line transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Minus aria-hidden="true" className="size-3.5" />
      </button>
    </div>
  );
}

function Tile({ icon, label, children, className }: { icon: ReactNode; label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5 rounded-panel border border-line bg-surface p-3", className)}>
      <span className="flex items-center gap-1.5 text-xs text-fg-muted">
        {icon}
        {label}
      </span>
      {children}
    </div>
  );
}

const COURSE_FORMS = { one: "دورة واحدة", two: "دورتان", few: "دورات", many: "دورة" } as const;

/** The student's personal discount on the path: what buying really costs, so a plan never claims more than it saves. */
function ownDiscountPercent(path: LearningPath): number {
  if (path.offer?.status === "active") return path.offer.discount_percent;
  return path.offer_preview && !path.offer_preview.needs_review ? path.offer_preview.percent : 0;
}

/**
 * The subscription plan that funds the path: subscribe on its page, then come back and add the path's
 * courses to the subscription in one click (a Choose-X plan uses one pick per course, in path order).
 */
function PlanBox({ path, actions }: { path: LearningPath; actions: RailActions }) {
  const plan = path.subscription_plan;
  if (!plan) return null;
  const perMonth = plan.billing_interval === "year" ? "شهريًا (يُدفع سنويًا)" : "شهريًا";
  // Face to face with buying the same courses, in the site currency only (the tiles format it).
  const covered = path.steps.filter((step) => step.via_plan && !step.owned);
  const separately = Math.round(covered.reduce((sum, step) => sum + (step.list_price ?? 0), 0) * (100 - ownDiscountPercent(path))) / 100;
  const months = pathMonths(covered.map((step) => ({ start: step.target_start ?? null, end: step.target_end ?? null })));
  const payments = months === null ? null : Math.ceil(months / (plan.billing_interval === "year" ? 12 : 1));
  const total = payments === null ? null : payments * plan.price;
  const faceOff = !plan.subscribed && total !== null && total < separately && plan.currency_code.toUpperCase() === siteConfig.currency;
  return (
    <div className="flex flex-col gap-2 rounded-panel border border-accent/60 bg-accent/5 p-3 text-sm leading-6">
      <span className="flex items-center gap-2 font-bold">
        <Ticket aria-hidden="true" className="size-4 text-accent" />
        اشتراك «{plan.title}»
      </span>
      {faceOff ? (
        <>
          <PriceFaceOff
            buy={{ name: "شراؤها منفصلة", amount: separately, detail: formatCount(covered.length, COURSE_FORMS) }}
            plan={{ name: plan.title, perMonth: plan.monthly_price, detail: "نفس الدورات ضمن اشتراكك" }}
          />
          <span className="font-bold">
            توفّر <bdi dir="ltr">{formatMoney(separately - total, plan.currency_code)}</bdi> على مدة مسارك
          </span>
        </>
      ) : null}
      <span>
        يغطي <strong>{formatCount(plan.covered_count, COURSE_FORMS)}</strong> من دورات المسار مقابل{" "}
        <bdi dir="ltr" className="font-bold">
          {formatMoney(plan.monthly_price, plan.currency_code)}
        </bdi>{" "}
        {perMonth}
        {plan.plan_type === "choose_x" && plan.selection_allowance ? <span className="text-fg-muted"> · تختار حتى {formatCount(plan.selection_allowance, COURSE_FORMS)}</span> : null}
      </span>
      {plan.subscribed ? (
        plan.pending_count > 0 ? (
          <>
            <span className="text-xs text-fg-muted">أنت مشترك. أضف دورات المسار إلى اشتراكك بترتيب المسار.</span>
            <Button size="sm" onClick={actions.onAddPlanCourses} disabled={actions.locked}>
              {actions.busy === "plan" ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <CheckCircle2 aria-hidden="true" className="size-4" />}
              أضف دورات المسار إلى اشتراكي
            </Button>
          </>
        ) : (
          <span className="flex items-center gap-2 text-green">
            <CheckCircle2 aria-hidden="true" className="size-4" />
            دورات المسار ضمن اشتراكك
          </span>
        )
      ) : (
        <>
          <span className="text-xs text-fg-muted">اشترك في الخطة، ثم عد إلى مسارك لتضيف دوراته إلى اشتراكك بضغطة واحدة.</span>
          <ButtonLink href={routes.subscriptionForPath(plan.slug, path.path_id)} size="sm">
            اشترك في الخطة
          </ButtonLink>
        </>
      )}
    </div>
  );
}

/** The planner recommended no plan, but one would still cost less than buying the rest of the path. */
function PathPlanOffer({ path, plans }: { path: LearningPath; plans: readonly OfferPlan[] }) {
  const open = (path.status === "proposed" || path.status === "active") && !path.subscription_plan && path.currency_code.toUpperCase() === siteConfig.currency;
  const offer = open
    ? offerForPath(
        path.steps
          .filter((step) => step.purchasable && !step.owned && !isFinished(step))
          .map((step) => ({
            productType: step.product_type ?? null,
            slug: step.product_slug ?? null,
            amount: step.list_price ?? null,
            start: step.target_start ?? null,
            end: step.target_end ?? null,
          })),
        ownDiscountPercent(path),
        plans,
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

function OfferBox({ path }: { path: LearningPath }) {
  const { offer, offer_preview: preview } = path;
  if (offer?.status === "active" || offer?.status === "redeemed") {
    return (
      <div className="flex flex-col gap-1 rounded-panel border border-green bg-green/5 p-3 text-sm">
        <span className="flex items-center gap-2 font-bold">
          <BadgePercent aria-hidden="true" className="size-4 text-green" />
          خصم شخصي <bdi dir="ltr">{formatNumber(offer.discount_percent)}%</bdi> على منتجات المسار
        </span>
        {offer.coupon_code ? (
          <span>
            الكود:{" "}
            <bdi dir="ltr" className="font-mono font-bold">
              {offer.coupon_code}
            </bdi>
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
      <div className="flex items-center gap-2 rounded-panel border border-line p-3 text-sm">
        <Clock aria-hidden="true" className="size-4 shrink-0 text-accent" />
        عرضك الخاص قيد المراجعة، وسنرسل لك إشعارًا فور اعتماده.
      </div>
    );
  }
  if (path.status === "proposed" && preview && preview.percent > 0) {
    return (
      <div className="flex items-start gap-2 rounded-panel border border-dashed border-green p-3 text-sm leading-6">
        <Sparkles aria-hidden="true" className="mt-1 size-4 shrink-0 text-green" />
        <span>
          {preview.needs_review ? (
            "عند بدء المسار نرسل طلب خصم خاص لك للمراجعة."
          ) : (
            <>
              عند بدء المسار تحصل على خصم شخصي <bdi dir="ltr">{formatNumber(preview.percent)}%</bdi> على منتجاته.
            </>
          )}
        </span>
      </div>
    );
  }
  return null;
}

/** The planner's reasoning (summary and what it understood), folded away until the student asks. */
function WhyDrawer({ path }: { path: LearningPath }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const insights = [...(path.insights ?? [])].sort((a, b) => insightRank(a.kind) - insightRank(b.kind));
  if (!path.summary && insights.length === 0) return null;

  return (
    <div className="rounded-panel border border-line bg-surface-alt/60">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full cursor-pointer items-center gap-2 p-3 text-start text-sm font-bold"
      >
        <Lightbulb aria-hidden="true" className="size-4 text-accent" />
        لماذا صممنا هذا المسار لك؟
        <ChevronDown aria-hidden="true" className={cn("ms-auto size-4 text-fg-muted transition-transform duration-300", open && "rotate-180")} />
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            id={panelId}
            key="why"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-3 px-3 pb-3 text-sm leading-6">
              {path.summary ? <p className="m-0 text-fg-muted">{path.summary}</p> : null}
              {insights.length > 0 ? (
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                  {insights.map((item, index) => (
                    <motion.li
                      key={`${item.kind}-${item.text}`}
                      initial={{ opacity: 0, x: 8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.05 * index }}
                      className="flex flex-wrap items-baseline gap-2"
                    >
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2 py-0.5 text-xs",
                          item.kind === "pain_point" || item.kind === "weakness"
                            ? "bg-coral/10 text-coral"
                            : item.kind === "strength"
                              ? "bg-green/15 text-fg"
                              : "bg-surface text-fg-muted",
                        )}
                      >
                        {INSIGHT_KIND_LABELS[item.kind] ?? item.kind}
                      </span>
                      <span className="min-w-0 flex-1">{item.text}</span>
                    </motion.li>
                  ))}
                </ul>
              ) : null}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function replanDraft(path: LearningPath, whatIf: WhatIf): string {
  const parts: string[] = [];
  if (whatIf.hours !== null && whatIf.hours !== path.weekly_hours) parts.push(`وقتي الأسبوعي صار ${formatCount(whatIf.hours, HOUR_FORMS)}`);
  if (path.budget && whatIf.budget !== null && whatIf.budget !== path.budget.monthly) {
    parts.push(`ميزانيتي الشهرية صارت ${wholeMoney(whatIf.budget, path.budget.currency)}`);
  }
  return parts.length > 0 ? `أعد جدولة مساري: ${parts.join("، و")}.` : "";
}

/** The sticky side rail: progress, the pace/budget/cost tiles with a what-if preview, the offer, the reasoning and the actions. */
export function PathRail({
  path,
  whatIf,
  actions,
  offerPlans,
}: {
  path: LearningPath;
  whatIf: WhatIf;
  actions: RailActions;
  offerPlans: readonly OfferPlan[];
}) {
  const changed =
    (whatIf.hours !== null && whatIf.hours !== path.weekly_hours) || (path.budget != null && whatIf.budget !== null && whatIf.budget !== path.budget.monthly);
  const editable = path.status === "proposed" || path.status === "active";
  const tracking = path.status === "active" || path.status === "completed";
  const budgetCurrency = path.budget?.currency ?? path.currency_code;
  const budgetStep = Math.max(5, Math.round((path.budget?.monthly ?? 50) / 10 / 5) * 5);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-4 rounded-panel border border-line bg-surface p-4">
        <RadialGauge percent={tracking ? path.progress_percent : 0} label="تقدّمك في المسار" />
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
            <span className={cn("rounded-full px-2 py-0.5", path.status === "active" ? "bg-accent text-on-accent" : "border border-line")}>
              {PATH_STATUS_LABELS[path.status] ?? path.status}
            </span>
            {path.version > 1 ? <span>النسخة {formatNumber(path.version)}</span> : null}
          </span>
          <h2 id={`learning-path-${path.path_id}`} className="m-0 text-lg leading-[1.45] font-bold">
            {path.title}
          </h2>
          {path.track_label ? <span className="text-xs text-fg-muted">{path.track_label}</span> : null}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {path.weekly_hours && whatIf.hours !== null ? (
          <Tile icon={<Clock aria-hidden="true" className="size-3.5" />} label="ساعات أسبوعيًا">
            {editable ? (
              <Stepper
                label="الساعات الأسبوعية"
                value={whatIf.hours}
                step={0.5}
                min={1}
                max={40}
                onChange={whatIf.setHours}
                display={<AnimatedValue value={whatIf.hours} format={(n) => formatNumber(Math.round(n * 2) / 2)} />}
              />
            ) : (
              <span className="text-lg font-bold">{formatCount(path.weekly_hours, HOUR_FORMS)}</span>
            )}
          </Tile>
        ) : null}
        {path.budget && whatIf.budget !== null ? (
          <Tile icon={<Wallet aria-hidden="true" className="size-3.5" />} label="ميزانية شهرية">
            {editable ? (
              <Stepper
                label="الميزانية الشهرية"
                value={whatIf.budget}
                step={budgetStep}
                min={0}
                max={Math.max(1000, path.budget.monthly * 5)}
                onChange={whatIf.setBudget}
                display={<AnimatedValue value={whatIf.budget} format={(n) => wholeMoney(n, budgetCurrency)} />}
              />
            ) : (
              <span className="text-lg font-bold">
                <bdi dir="ltr">{formatMoney(path.budget.monthly, budgetCurrency)}</bdi>
              </span>
            )}
          </Tile>
        ) : null}
        <Tile icon={<ShoppingCart aria-hidden="true" className="size-3.5" />} label="صافي التكلفة" className="col-span-2">
          <span className="flex flex-wrap items-baseline gap-2">
            {path.total_offer > 0 ? (
              <AnimatedValue value={path.total_offer} format={(n) => formatMoney(Math.round(n), path.currency_code)} className="text-2xl font-bold" />
            ) : (
              <span className="text-lg font-bold">بدون تكلفة إضافية</span>
            )}
            {path.total_offer < path.total_list ? (
              <s className="text-sm text-fg-muted">
                <bdi dir="ltr">{formatMoney(path.total_list, path.currency_code)}</bdi>
              </s>
            ) : null}
          </span>
          {whatIf.months !== null && whatIf.months > 0 ? (
            <span className="text-xs text-fg-muted">
              تغطيها ميزانيتك خلال <strong className="text-fg">{formatCount(whatIf.months, MONTH_FORMS)}</strong>
            </span>
          ) : null}
        </Tile>
      </div>

      <AnimatePresence initial={false}>
        {changed ? (
          <motion.div
            key="what-if"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-2 rounded-panel border border-dashed border-accent/60 bg-accent/5 p-3 text-sm leading-6">
              <span className="flex items-center gap-2 font-bold">
                <CalendarClock aria-hidden="true" className="size-4 text-accent" />
                معاينة بالإيقاع الجديد
              </span>
              {whatIf.previewFinish && whatIf.savedFinish && whatIf.previewFinish !== whatIf.savedFinish ? (
                <span>
                  تنتهي في <strong>{formatCalendarDate(whatIf.previewFinish)}</strong>
                  <span className="text-fg-muted"> بدلًا من {formatCalendarDate(whatIf.savedFinish)}</span>
                </span>
              ) : null}
              <span className="text-xs text-fg-muted">المواعيد في المسار تتحدّث للمعاينة فقط. لاعتمادها اطلب من المخطِّط إعادة الجدولة.</span>
              <span className="flex flex-wrap gap-2">
                <Button size="sm" disabled={actions.locked} onClick={() => actions.onReplan(replanDraft(path, whatIf))}>
                  اعتمد بإعادة التخطيط
                </Button>
                <Button size="sm" variant="ghost" onClick={whatIf.reset}>
                  <RotateCcw aria-hidden="true" className="size-4" />
                  إرجاع
                </Button>
              </span>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <PlanBox path={path} actions={actions} />

      <PathPlanOffer path={path} plans={offerPlans} />

      <OfferBox path={path} />

      <WhyDrawer path={path} />

      <div className="flex flex-col gap-2">
        {path.status === "proposed" ? (
          <Button block onClick={actions.onAccept} disabled={actions.locked}>
            {actions.busy === "accept" ? (
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 aria-hidden="true" className="size-4" />
            )}
            ابدأ المسار وأضفه لخطتي
          </Button>
        ) : null}
        {actions.buyPhase !== null ? (
          <Button block onClick={() => actions.onBuyPhase(actions.buyPhase as number)} disabled={actions.locked}>
            {actions.busy === "cart" ? (
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <ShoppingCart aria-hidden="true" className="size-4" />
            )}
            أضف المرحلة {formatNumber(actions.buyPhase)} للسلة
          </Button>
        ) : null}
        {editable ? (
          <div className="flex gap-2">
            <Button variant="soft" className="flex-1" onClick={() => actions.onReplan()} disabled={actions.locked}>
              {path.status === "proposed" ? "اطلب تعديلًا" : "أعد التخطيط"}
            </Button>
            <Button variant="ghost" onClick={actions.onArchive} disabled={actions.locked}>
              {actions.busy === "archive" ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
              أرشفة
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
