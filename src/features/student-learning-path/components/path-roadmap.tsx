"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowLeft, Check, ChevronDown, Clock, Flag, FlaskConical, LoaderCircle, ShoppingCart, Target } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useId, useLayoutEffect, useRef, useState } from "react";

import { ButtonLink, Button } from "@/components/ui/button";
import type { LearningPath, LearningPathPhase, LearningPathStep } from "@/lib/api/learning-paths";
import { cn } from "@/lib/cn";
import { formatCalendarDate, formatCount, formatMoney, formatNumber } from "@/lib/format";

import { HOUR_FORMS, STEP_KIND_LABELS, STEP_STATUS_LABELS, stepHref } from "../model/labels";
import { isFinished, type Schedule, type StepDates } from "../model/schedule";

const STEP_FORMS = {
  one: "خطوة واحدة",
  two: "خطوتان",
  few: "خطوات",
  many: "خطوة",
} as const;
const EASE = [0.22, 1, 0.36, 1] as const;

export type RoadmapActions = {
  /** The phase whose products are being added to the cart (its button spins), or null. */
  buyingPhase: number | null;
  locked: boolean;
  /** Null when the path's products cannot be bought yet (a proposal, an archived path). */
  onBuyPhase: ((phase: number) => void) | null;
};

type PhaseState = "done" | "active" | "upcoming";

function Money({ amount, currency }: { amount: number; currency: string }) {
  return <bdi dir="ltr">{formatMoney(amount, currency)}</bdi>;
}

function DateRange({ dates }: { dates: StepDates | undefined }) {
  if (!dates?.start) return null;
  return (
    <motion.span key={`${dates.start}-${dates.end}`} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
      {formatCalendarDate(dates.start)}
      {dates.end ? ` – ${formatCalendarDate(dates.end)}` : ""}
    </motion.span>
  );
}

/** The step's node on the spine: done, running, a milestone or still ahead. */
function SpineNode({ step }: { step: LearningPathStep }) {
  const done = step.status === "done";
  const running = step.status === "in_progress";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative z-10 grid size-8 shrink-0 place-items-center rounded-full border-2 bg-surface transition-colors",
        done ? "border-accent bg-accent text-on-accent" : running ? "border-accent text-accent" : "border-line text-fg-muted",
      )}
    >
      {done ? (
        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 22 }}>
          <Check className="size-4" strokeWidth={3} />
        </motion.span>
      ) : running ? (
        <>
          <span className="absolute inset-0 animate-ping rounded-full bg-accent/25 motion-reduce:animate-none" />
          <span className="size-2.5 rounded-full bg-accent" />
        </>
      ) : step.kind === "milestone" ? (
        <Flag className="size-3.5" />
      ) : step.kind === "lab" ? (
        <FlaskConical className="size-3.5" />
      ) : (
        <span className="size-2 rounded-full bg-line-strong" />
      )}
    </span>
  );
}

/** Ownership or price, next to the title. */
function StepPill({ step, currency }: { step: LearningPathStep; currency: string }) {
  if (step.repeatable) {
    return (
      <span className="rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">
        جلسة جديدة
        {step.list_price ? (
          <>
            {" "}
            · <Money amount={step.list_price} currency={currency} />
          </>
        ) : null}
      </span>
    );
  }
  if (step.owned) return <span className="rounded-full bg-green/15 px-2 py-0.5 text-xs font-medium text-fg">لديك بالفعل</span>;
  if (step.via_plan) return <span className="rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">ضمن الاشتراك</span>;
  if (step.list_price) {
    return (
      <span className="rounded-full border border-line-strong px-2 py-0.5 text-xs font-bold">
        <Money amount={step.list_price} currency={currency} />
      </span>
    );
  }
  return null;
}

/** What the step's button does: resume what the student owns, open a lab, or see the product to buy or book. */
function stepAction(step: LearningPathStep): string {
  if (step.kind === "lab") return "افتح المختبر";
  if (step.owned && step.kind !== "consultation") return step.status === "done" ? "راجع المحتوى" : "متابعة التعلّم";
  if (step.kind === "consultation") return "احجز الاستشارة";
  return "عرض التفاصيل";
}

function StepCard({ step, currency, dates }: { step: LearningPathStep; currency: string; dates: StepDates | undefined }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const href = stepHref(step);
  const done = step.status === "done";
  const skipped = step.status === "skipped";
  const resumable = href && step.owned && !done && step.kind !== "consultation";
  const hasDetails = Boolean(step.addresses || step.rationale || step.repeatable || href || dates?.start);

  return (
    <li data-reveal className="relative flex gap-3">
      <SpineNode step={step} />
      <div
        className={cn(
          "group min-w-0 flex-1 rounded-panel border bg-surface transition-[border-color,box-shadow] duration-200",
          step.owned && !step.repeatable && !done
            ? "border-green/60 shadow-[inset_-3px_0_0_var(--green)] hover:shadow-[inset_-3px_0_0_var(--green),0_0_0_3px_color-mix(in_srgb,var(--green)_18%,transparent)]"
            : step.status === "in_progress"
              ? "border-accent/60 shadow-[inset_-3px_0_0_var(--accent)]"
              : "border-line hover:border-line-strong",
          (done || skipped) && "opacity-70",
        )}
      >
        <div className="flex items-center gap-2 p-3">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            disabled={!hasDetails}
            onClick={() => setOpen((value) => !value)}
            className="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-1.5 text-start disabled:cursor-default"
          >
            <span className="flex w-full flex-wrap items-center gap-2">
              <span className="rounded-full bg-surface-alt px-2 py-0.5 text-xs text-fg-muted">{STEP_KIND_LABELS[step.kind] ?? step.kind}</span>
              <span className={cn("min-w-0 font-medium leading-6", (done || skipped) && "text-fg-muted line-through")}>{step.title}</span>
              <StepPill step={step} currency={currency} />
            </span>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
              {step.est_hours ? (
                <span className="inline-flex items-center gap-1">
                  <Clock aria-hidden="true" className="size-3.5" />
                  {formatCount(step.est_hours, HOUR_FORMS)}
                </span>
              ) : null}
              <span>
                {STEP_STATUS_LABELS[step.status] ?? step.status}
                {step.progress_percent > 0 && !done ? (
                  <>
                    {" "}
                    · <bdi dir="ltr">{formatNumber(step.progress_percent)}%</bdi>
                  </>
                ) : null}
              </span>
              <DateRange dates={dates} />
            </span>
          </button>
          {resumable ? (
            <ButtonLink
              href={href}
              size="sm"
              className="hidden shrink-0 transition-opacity duration-200 md:inline-flex md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100"
            >
              متابعة
              <ArrowLeft aria-hidden="true" className="size-4" />
            </ButtonLink>
          ) : null}
          {hasDetails ? (
            <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 text-fg-muted transition-transform duration-300", open && "rotate-180")} />
          ) : null}
        </div>

        <AnimatePresence initial={false}>
          {open ? (
            <motion.div
              id={panelId}
              key="details"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.32, ease: EASE }}
              className="overflow-hidden"
            >
              <div className="flex flex-col gap-2 border-t border-line px-3 pt-3 pb-3 text-sm leading-6">
                {step.addresses ? (
                  <p className="m-0 flex items-start gap-1.5">
                    <Target aria-hidden="true" className="mt-1 size-3.5 shrink-0 text-accent" />
                    <span>
                      <span className="text-fg-muted">تعالج: </span>
                      {step.addresses}
                    </span>
                  </p>
                ) : null}
                {step.rationale ? <p className="m-0 text-fg-muted">{step.rationale}</p> : null}
                {step.repeatable ? (
                  <p className="m-0 text-xs leading-5 text-fg-muted">
                    كل استشارة حجز جديد مدفوع، حتى لو حجزت مع خبرائنا من قبل. تُحجز من صفحة الخبير ولا تُضاف للسلة.
                  </p>
                ) : null}
                {step.progress_percent > 0 && !done ? (
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-alt">
                      <motion.div
                        className="h-full rounded-full bg-accent"
                        initial={{ inlineSize: 0 }}
                        animate={{ inlineSize: `${step.progress_percent}%` }}
                        transition={{ duration: 0.6, ease: EASE }}
                      />
                    </div>
                    <bdi dir="ltr" className="text-xs">
                      {formatNumber(step.progress_percent)}%
                    </bdi>
                  </div>
                ) : null}
                {href ? (
                  <div>
                    <ButtonLink href={href} variant={step.owned ? "primary" : "soft"} size="sm">
                      {stepAction(step)}
                      <ArrowLeft aria-hidden="true" className="size-4" />
                    </ButtonLink>
                  </div>
                ) : null}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </li>
  );
}

function phaseSummary(steps: readonly LearningPathStep[]): string {
  const kinds = new Map<string, number>();
  for (const step of steps) kinds.set(step.kind, (kinds.get(step.kind) ?? 0) + 1);
  const parts = [...kinds].map(([kind, count]) => `${STEP_KIND_LABELS[kind] ?? kind}${count > 1 ? ` ×${formatNumber(count)}` : ""}`);
  return [formatCount(steps.length, STEP_FORMS), ...parts].join(" · ");
}

const PHASE_STATE_LABELS: Record<PhaseState, string> = {
  done: "مكتملة",
  active: "نشطة",
  upcoming: "مجدولة",
};

function PhaseBlock({
  phase,
  steps,
  state,
  path,
  schedule,
  actions,
  defaultOpen,
}: {
  phase: LearningPathPhase;
  steps: readonly LearningPathStep[];
  state: PhaseState;
  path: LearningPath;
  schedule: Schedule;
  actions: RoadmapActions;
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  const finished = steps.filter(isFinished).length;
  const fill = steps.length > 0 ? finished / steps.length : 0;
  const start = schedule.phaseStarts.get(phase.phase) ?? steps.map((step) => schedule.steps.get(step.step_id)?.start).find(Boolean) ?? null;
  const ends = steps.map((step) => schedule.steps.get(step.step_id)?.end).filter((value): value is string => Boolean(value));
  const end = ends.length > 0 ? ends.reduce((a, b) => (a > b ? a : b)) : null;
  const buyable = actions.onBuyPhase !== null && steps.some((step) => step.purchasable && !step.owned && step.kind !== "consultation");
  const discounted = phase.offer_total < phase.list_total;

  return (
    <li data-reveal className="flex flex-col gap-3">
      <div
        className={cn(
          "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-panel border px-3 py-2.5",
          state === "active" ? "border-accent/50 bg-accent/5" : "border-line bg-surface-alt/60",
        )}
      >
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className="flex min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 text-start"
        >
          <span
            aria-hidden="true"
            className={cn("size-2.5 shrink-0 rounded-full", state === "active" ? "bg-accent" : state === "done" ? "bg-green" : "border-2 border-line-strong")}
          />
          <span className="text-base font-bold">المرحلة {formatNumber(phase.phase)}</span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs",
              state === "active" ? "bg-accent text-on-accent" : state === "done" ? "bg-green/15 text-fg" : "border border-line text-fg-muted",
            )}
          >
            {PHASE_STATE_LABELS[state]}
          </span>
          {start ? (
            <motion.span key={`${start}-${end}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-sm text-fg-muted">
              {formatCalendarDate(start)}
              {end && end !== start ? ` – ${formatCalendarDate(end)}` : ""}
            </motion.span>
          ) : null}
          {!open ? <span className="w-full text-xs text-fg-muted md:w-auto">{phaseSummary(steps)}</span> : null}
          <ChevronDown aria-hidden="true" className={cn("ms-auto size-4 text-fg-muted transition-transform duration-300", open && "rotate-180")} />
        </button>
        <span className="flex items-center gap-2 text-sm">
          {phase.list_total > 0 ? (
            <>
              {discounted ? (
                <s className="text-fg-muted">
                  <Money amount={phase.list_total} currency={path.currency_code} />
                </s>
              ) : null}
              <strong>
                <Money amount={phase.offer_total} currency={path.currency_code} />
              </strong>
            </>
          ) : (
            <span className="text-fg-muted">بدون تكلفة إضافية</span>
          )}
          {buyable && actions.onBuyPhase ? (
            <Button size="sm" variant="soft" disabled={actions.locked} onClick={() => actions.onBuyPhase?.(phase.phase)}>
              {actions.buyingPhase === phase.phase ? (
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              ) : (
                <ShoppingCart aria-hidden="true" className="size-4" />
              )}
              أضف للسلة
            </Button>
          ) : null}
        </span>
      </div>

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            id={panelId}
            key="steps"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.4, ease: EASE }}
            className="overflow-hidden"
          >
            <div className="relative pb-1">
              {/* The spine: a track under the step nodes, filled in the accent colour as steps are finished. */}
              <span aria-hidden="true" data-spine className="absolute inset-y-4 start-[15px] w-0.5 origin-top rounded-full bg-line" />
              <motion.span
                aria-hidden="true"
                className="absolute inset-y-4 start-[15px] w-0.5 origin-top rounded-full bg-accent"
                initial={{ scaleY: 0 }}
                animate={{ scaleY: fill }}
                transition={{ duration: 0.9, ease: EASE, delay: 0.2 }}
              />
              <ol className="m-0 flex list-none flex-col gap-3 p-0">
                {steps.map((step) => (
                  <StepCard key={step.step_id} step={step} currency={path.currency_code} dates={schedule.steps.get(step.step_id)} />
                ))}
              </ol>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </li>
  );
}

/** The phases as a vertical roadmap: the active phase open, finished and later ones folded into a summary bar. */
export function PathRoadmap({ path, schedule, actions }: { path: LearningPath; schedule: Schedule; actions: RoadmapActions }) {
  const root = useRef<HTMLOListElement>(null);
  const phases: LearningPathPhase[] =
    path.phases.length > 0
      ? path.phases
      : [...new Set(path.steps.map((step) => step.phase))].map((phase) => ({ phase, list_total: 0, offer_total: 0 }) as LearningPathPhase);
  const next = path.steps.find((step) => !isFinished(step));
  const activePhase = next?.phase ?? null;

  // GSAP reveal: phases and cards rise in as they scroll into view, once. Reduced motion: no reveal.
  useLayoutEffect(() => {
    const node = root.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.registerPlugin(ScrollTrigger);
    const context = gsap.context(() => {
      ScrollTrigger.batch(node.querySelectorAll("[data-reveal]"), {
        start: "top 92%",
        once: true,
        onEnter: (batch) =>
          gsap.fromTo(
            batch,
            { autoAlpha: 0, y: 18 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.55,
              ease: "power3.out",
              stagger: 0.06,
              overwrite: true,
            },
          ),
      });
      gsap.from(node.querySelectorAll("[data-spine]"), {
        scaleY: 0,
        duration: 0.9,
        ease: "power2.out",
      });
    }, node);
    return () => context.revert();
  }, [path.path_id]);

  return (
    <ol ref={root} aria-label="مراحل المسار" className="m-0 flex list-none flex-col gap-5 p-0">
      {phases.map((phase) => {
        const steps = path.steps.filter((step) => step.phase === phase.phase);
        const state: PhaseState = steps.every(isFinished) ? "done" : phase.phase === activePhase ? "active" : "upcoming";
        return (
          <PhaseBlock
            key={phase.phase}
            phase={phase}
            steps={steps}
            state={state}
            path={path}
            schedule={schedule}
            actions={actions}
            defaultOpen={phases.length === 1 || state === "active" || (activePhase === null && phase === phases[0])}
          />
        );
      })}
    </ol>
  );
}
