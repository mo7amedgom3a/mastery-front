"use client";

import { CalendarRange, ChevronLeft, History, Info } from "lucide-react";

import type { PlannerPlan } from "@/lib/api/planner";
import { cn } from "@/lib/cn";
import { formatCalendarDate } from "@/lib/format";

import { SOURCE_META } from "../model/calendar";
import { planState } from "./plan-details";

export function PlanStrip({
  plans,
  selectedId,
  onSelect,
  onEdit,
}: {
  plans: readonly PlannerPlan[];
  selectedId: string | null;
  onSelect: (plan: PlannerPlan | null) => void;
  onEdit: (plan: PlannerPlan) => void;
}) {
  return (
    <section aria-labelledby="planner-plans-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="planner-plans-title" className="m-0 flex items-center gap-2 text-base font-bold">
          <CalendarRange aria-hidden="true" className="size-4 fill-none text-accent" />
          خطط التعلّم
        </h2>
      </div>
      {plans.length === 0 ? (
        <p className="m-0 text-sm text-fg-muted">حدّد مدة لتعلّم شيء ما، مثل إنهاء كورس خلال أسبوعين، ثم وزّع عليها المهام. أنشئها من زر «إضافة» ← «خطة تعلّم».</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {plans.map((plan) => {
            const percent = plan.todo_total ? Math.round((plan.todo_done / plan.todo_total) * 100) : 0;
            const active = selectedId === plan.plan_id;
            return (
              <li key={plan.plan_id} className={cn("flex items-stretch gap-2 rounded-panel border", active ? "border-fg" : "border-line")}>
                <button
                  type="button"
                  onClick={() => onSelect(active ? null : plan)}
                  aria-pressed={active}
                  className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 border-0 bg-transparent p-3 text-start font-[inherit] text-fg"
                >
                  <span aria-hidden="true" className={cn("mt-1 size-3 shrink-0 rounded-full", SOURCE_META.plan.swatch)} />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className={cn("truncate font-medium", plan.status !== "active" && "text-fg-muted")}>
                      {plan.title}
                      {plan.status === "archived" ? <span className="ms-2 rounded-full bg-fg/8 px-2 py-0.5 text-xs font-normal">سابقة</span> : null}
                    </span>
                    <span className="text-xs text-fg-muted">
                      {formatCalendarDate(plan.starts_on)} – {formatCalendarDate(plan.ends_on)}
                      {plan.product ? ` · ${plan.product.title}` : ""}
                    </span>
                    {plan.todo_total ? (
                      <span className="flex items-center gap-2">
                        <span
                          className="ma-progress__track h-1.5 flex-1"
                          role="progressbar"
                          aria-label={`تقدّم ${plan.title}`}
                          aria-valuenow={percent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <span className="ma-progress__bar block h-full" style={{ width: `${percent}%` }} />
                        </span>
                        <span className="text-xs text-fg-muted">
                          {plan.todo_done}/{plan.todo_total}
                        </span>
                      </span>
                    ) : null}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(plan)}
                  aria-label={`تفاصيل خطة ${plan.title}`}
                  className="ma-btn ma-btn--bare ma-btn--icon m-1 size-9 min-h-9 shrink-0"
                >
                  <Info aria-hidden="true" className="size-4 fill-none" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/**
 * Old plans (put away, done, or past their end date), newest first, folded by default. Opening one
 * jumps the calendar to it and shows its details.
 */
export function PastPlans({
  plans,
  today,
  onOpen,
}: {
  plans: readonly PlannerPlan[];
  today: string;
  onOpen: (plan: PlannerPlan) => void;
}) {
  if (plans.length === 0) return null;
  return (
    <details className="group rounded-panel border border-line bg-surface">
      <summary className="flex cursor-pointer list-none items-center gap-2 p-3 font-bold [&::-webkit-details-marker]:hidden">
        <History aria-hidden="true" className="size-4 fill-none text-accent" />
        الخطط السابقة
        <span className="text-sm font-normal text-fg-muted">({plans.length})</span>
        <ChevronLeft aria-hidden="true" className="ms-auto size-4 fill-none transition-transform group-open:-rotate-90" />
      </summary>
      <ul className="m-0 flex list-none flex-col gap-1 border-t border-line p-2">
        {plans.map((plan) => {
          const state = planState(plan, today);
          return (
            <li key={plan.plan_id}>
              <button
                type="button"
                onClick={() => onOpen(plan)}
                className="flex w-full cursor-pointer items-start gap-3 rounded-control border-0 bg-transparent p-2 text-start font-[inherit] text-fg hover:bg-fg/5"
              >
                <span aria-hidden="true" className={cn("mt-1.5 size-2.5 shrink-0 rounded-full opacity-60", SOURCE_META.plan.swatch)} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate font-medium">{plan.title}</span>
                  <span className="text-xs text-fg-muted">
                    {formatCalendarDate(plan.starts_on)} – {formatCalendarDate(plan.ends_on)}
                    {plan.todo_total ? ` · ${plan.todo_done}/${plan.todo_total} مهام` : ""}
                  </span>
                </span>
                <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-bold", state.tone)}>{state.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
