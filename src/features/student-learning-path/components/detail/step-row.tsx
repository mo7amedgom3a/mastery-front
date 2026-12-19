"use client";

import { Check, CircleCheck, Plus, Replace, Trash2 } from "lucide-react";
import type { ReactNode } from "react";

import type { LearningPathStep } from "@/lib/api/learning-paths";
import { cn } from "@/lib/cn";
import { formatCalendarDate, formatCount, formatNumber } from "@/lib/format";

import { HOUR_FORMS, STEP_KIND_LABELS } from "../../model/labels";
import { isDone, isStarted, needsBuying } from "../../model/path";
import { money } from "../../ui/price-line";
import { StepTypeIcon } from "../../ui/step-type-icon";

/** «اعتمد … في المسار»: the noun for each kind of step. */
const INCLUDE_NOUN: Record<string, string> = {
  consultation: "هذه الاستشارة",
  lab: "هذا المختبر",
  live_diploma: "هذه الدبلومة",
  package: "هذه الباقة",
};

/** What a row (or a canvas node) can ask for; the builder fills the edit actions in. */
export type StepHandlers = {
  editing: boolean;
  busy: boolean;
  onDetails: (step: LearningPathStep) => void;
  onToggle?: (step: LearningPathStep, included: boolean) => void;
  onRemove?: (step: LearningPathStep) => void;
  onSwap?: (step: LearningPathStep) => void;
  /** Add a step after `after` (null: at the start of the stage). */
  onInsert?: (phase: number, after: LearningPathStep | null) => void;
};

/** Whether the student may still change this step (finished and started steps stay as they are). */
export const canRemove = (step: LearningPathStep) => !isDone(step) && !isStarted(step);
export const canSwap = (step: LearningPathStep) => canRemove(step) && Boolean(step.product_id);
export const canUntick = (step: LearningPathStep) => !isDone(step) && step.kind !== "milestone";

/** The row's one line of facts: type, hours, ownership, and the price or date only when they matter. */
function Facts({ step, currency, showDates }: { step: LearningPathStep; currency: string; showDates: boolean }) {
  const parts: ReactNode[] = [<span key="kind">{STEP_KIND_LABELS[step.kind] ?? step.kind}</span>];
  if (step.est_hours) parts.push(<span key="hours">{formatCount(Math.round(step.est_hours), HOUR_FORMS)}</span>);
  if (step.status === "in_progress" || (step.progress_percent > 0 && !isDone(step))) {
    parts.push(
      <span key="progress" className="text-fg">
        قيد التعلّم <bdi dir="ltr">{formatNumber(step.progress_percent)}%</bdi>
      </span>,
    );
  }
  if (step.owned) {
    parts.push(
      <span key="owned" className="inline-flex items-center gap-1 text-green" title="مملوكة">
        <CircleCheck aria-hidden="true" className="size-3.5 fill-none" />
        <span className="sr-only">مملوكة</span>
      </span>,
    );
  } else if (step.via_plan) {
    parts.push(<span key="plan">ضمن اشتراكك</span>);
  } else if (needsBuying(step) && step.list_price) {
    parts.push(<span key="price">{money(step.list_price, currency)}</span>);
  }
  if (showDates && step.target_start && !isDone(step)) parts.push(<span key="date">من {formatCalendarDate(step.target_start)}</span>);
  return (
    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-5 text-fg-muted">
      {parts.map((part, index) => (
        <span key={index} className="inline-flex items-center gap-1.5">
          {index > 0 ? <span aria-hidden="true">·</span> : null}
          {part}
        </span>
      ))}
    </span>
  );
}

/**
 * One step in a stage's timeline: the type icon on the connector, the title first, and one quiet line
 * of facts. In the builder: the include tick, swap and remove.
 */
export function StepRow({
  step,
  currency,
  handlers,
  showDates,
  last,
}: {
  step: LearningPathStep;
  currency: string;
  handlers: StepHandlers;
  showDates: boolean;
  last: boolean;
}) {
  const done = isDone(step);
  const { editing, busy } = handlers;
  const tickId = `lp-include-${step.step_id}`;
  return (
    <li className="relative flex gap-3 pb-4">
      {/* The connector: filled up to the steps the student finished. */}
      {!last ? (
        <span aria-hidden="true" className={cn("absolute start-4 top-9 bottom-0 w-0.5 -translate-x-1/2 rtl:translate-x-1/2", done ? "bg-accent" : "bg-line")} />
      ) : null}
      <span className="relative">
        <StepTypeIcon kind={step.kind} className={cn(done && "bg-accent text-on-accent", !step.included && "opacity-50")} />
        {done ? (
          <span className="absolute -end-1 -bottom-1 grid size-4 place-items-center rounded-full bg-green text-on-accent">
            <Check aria-hidden="true" className="size-3" />
            <span className="sr-only">مكتملة</span>
          </span>
        ) : null}
      </span>
      <div className={cn("flex min-w-0 flex-1 flex-col gap-1", !step.included && "opacity-60")}>
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <span className={cn("min-w-0 flex-1 leading-7 font-bold", !step.included && "line-through decoration-fg-muted")}>{step.title}</span>
          <button
            type="button"
            onClick={() => handlers.onDetails(step)}
            className="shrink-0 cursor-pointer text-sm text-accent underline-offset-4 hover:underline"
          >
            عرض التفاصيل
          </button>
        </div>
        <Facts step={step} currency={currency} showDates={showDates} />
        {editing ? (
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            {step.kind !== "milestone" ? (
              <label htmlFor={tickId} className={cn("inline-flex items-center gap-2", canUntick(step) ? "cursor-pointer" : "cursor-not-allowed text-fg-muted")}>
                <input
                  id={tickId}
                  type="checkbox"
                  className="size-4 accent-(--accent)"
                  checked={step.included}
                  disabled={busy || !canUntick(step)}
                  onChange={(event) => handlers.onToggle?.(step, event.target.checked)}
                />
                اعتمد {INCLUDE_NOUN[step.kind] ?? "هذه الدورة"} في المسار
              </label>
            ) : null}
            {canSwap(step) && handlers.onSwap ? (
              <button type="button" disabled={busy} onClick={() => handlers.onSwap?.(step)} className="inline-flex cursor-pointer items-center gap-1.5 text-fg-muted hover:text-fg disabled:opacity-50">
                <Replace aria-hidden="true" className="size-4 fill-none" />
                استبدال
              </button>
            ) : null}
            {canRemove(step) && handlers.onRemove ? (
              <button type="button" disabled={busy} onClick={() => handlers.onRemove?.(step)} className="inline-flex cursor-pointer items-center gap-1.5 text-fg-muted hover:text-coral disabled:opacity-50">
                <Trash2 aria-hidden="true" className="size-4 fill-none" />
                حذف
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

/** "Add here": the slot between two steps (or at a stage's start) in the builder. */
export function InsertSlot({ onClick, disabled, label = "أضف دورة هنا" }: { onClick: () => void; disabled: boolean; label?: string }) {
  return (
    <li className="relative -mt-2 mb-2 ps-11">
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-dashed border-line px-3 py-1 text-xs text-fg-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
      >
        <Plus aria-hidden="true" className="size-3.5" />
        {label}
      </button>
    </li>
  );
}
