"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarDays, CheckCircle2, Circle, Pencil, Target } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { plannerQueries, type PlannerItem, type PlannerPlan } from "@/lib/api/planner";
import { cn } from "@/lib/cn";
import { formatCalendarDate, formatLongDate, formatTimeOfDay } from "@/lib/format";

import { SOURCE_META } from "../model/calendar";
import { PlannerDialog } from "./planner-dialog";

/** Where a plan stands: running, done, past its end date, or put away (archived = an old plan). */
export function planState(plan: Pick<PlannerPlan, "status" | "ends_on">, today: string): { label: string; tone: string } {
  if (plan.status === "archived") return { label: "خطة سابقة", tone: "bg-fg/8 text-fg-muted" };
  if (plan.status === "completed") return { label: "منجزة", tone: "bg-green/20 text-fg" };
  if (plan.ends_on < today) return { label: "انتهت مدتها", tone: "bg-yellow/30 text-fg" };
  return { label: "جارية", tone: "bg-lilac/30 text-fg" };
}

function itemWhen(item: PlannerItem): string {
  const start = new Date(item.starts_at);
  return item.all_day ? formatLongDate(start) : `${formatLongDate(start)} · ${formatTimeOfDay(start)}`;
}

/**
 * Everything about one plan, old (archived) plans included: dates, goal, linked course, progress and
 * every note, todo and study block in it, in date order. Editing stays with the plan editor.
 */
export function PlanDetails({
  planId,
  fallback,
  today,
  onClose,
  onEdit,
  onShowInCalendar,
}: {
  planId: string;
  /** The plan from the list, shown while the details load. */
  fallback?: PlannerPlan;
  today: string;
  onClose: () => void;
  onEdit: (plan: PlannerPlan) => void;
  onShowInCalendar: (plan: PlannerPlan) => void;
}) {
  const detail = useQuery(plannerQueries.plan(planId));
  const plan = detail.data ?? fallback;
  const items = detail.data?.items ?? [];
  const state = plan ? planState(plan, today) : null;
  const percent = plan?.todo_total ? Math.round((plan.todo_done / plan.todo_total) * 100) : 0;
  const doneItems = items.filter((item) => item.kind === "todo" && item.is_done).length;

  return (
    <PlannerDialog
      title={plan?.title ?? "تفاصيل الخطة"}
      subtitle={plan ? `${formatCalendarDate(plan.starts_on)} – ${formatCalendarDate(plan.ends_on)}` : undefined}
      onClose={onClose}
    >
      {!plan ? (
        <div role="status">
          <span className="sr-only">جارٍ تحميل الخطة…</span>
          <Skeleton className="h-40" />
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {state ? <span className={cn("rounded-full px-3 py-1 text-xs font-bold", state.tone)}>{state.label}</span> : null}
            {plan.source === "ai" ? <span className="rounded-full bg-sky/25 px-3 py-1 text-xs font-bold">أعدّها الذكاء الاصطناعي</span> : null}
            {plan.product ? <span className="text-fg-muted">· {plan.product.title}</span> : null}
          </div>

          {plan.goal ? (
            <div className="flex gap-3 rounded-panel border border-line bg-fg/5 p-3">
              <Target aria-hidden="true" className="mt-0.5 size-5 shrink-0 fill-none text-accent" />
              <p className="m-0 text-sm whitespace-pre-line">{plan.goal}</p>
            </div>
          ) : null}

          {plan.todo_total ? (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">التقدّم في المهام</span>
                <span className="text-fg-muted">
                  {plan.todo_done} من {plan.todo_total} · {percent}%
                </span>
              </div>
              <span
                className="ma-progress__track h-2"
                role="progressbar"
                aria-label={`تقدّم ${plan.title}`}
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <span className="ma-progress__bar block h-full" style={{ width: `${percent}%` }} />
              </span>
            </div>
          ) : null}

          <section aria-labelledby="plan-items-title" className="flex flex-col gap-2">
            <h3 id="plan-items-title" className="m-0 text-base font-bold">
              محتوى الخطة {items.length ? <span className="text-sm font-normal text-fg-muted">({items.length}{doneItems ? ` · ${doneItems} منجزة` : ""})</span> : null}
            </h3>
            {detail.isPending ? (
              <Skeleton className="h-24" />
            ) : detail.isError ? (
              <p className="m-0 text-sm text-fg-muted">تعذّر تحميل عناصر الخطة. حاول مرة أخرى.</p>
            ) : items.length === 0 ? (
              <p className="m-0 text-sm text-fg-muted">لا توجد عناصر محفوظة في هذه الخطة.</p>
            ) : (
              <ol className="m-0 flex list-none flex-col gap-2 p-0">
                {items.map((item) => {
                  const meta = SOURCE_META[item.kind];
                  const done = item.kind === "todo" && item.is_done;
                  const Icon = item.kind === "todo" ? (done ? CheckCircle2 : Circle) : meta.icon;
                  return (
                    <li key={item.item_id} className="relative flex gap-3 overflow-hidden rounded-panel border border-line p-3 ps-4">
                      <span aria-hidden="true" className={cn("absolute inset-y-0 start-0 w-1.5", meta.swatch)} />
                      <Icon aria-hidden="true" className={cn("mt-0.5 size-5 shrink-0 fill-none", done ? "text-green" : "text-fg-muted")} />
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-xs text-fg-muted">
                          <span className="font-bold text-fg">{meta.label}</span> · {itemWhen(item)}
                          {done ? " · منجزة" : ""}
                        </span>
                        <span className={cn("font-medium break-words", done && "text-fg-muted line-through")}>{item.title}</span>
                        {item.body ? <span className="line-clamp-3 text-sm whitespace-pre-line text-fg-muted">{item.body}</span> : null}
                        {item.product ? <span className="text-xs text-fg-muted">{item.product.title}</span> : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="ma-btn ma-btn--secondary" onClick={() => onShowInCalendar(plan)}>
              <CalendarDays aria-hidden="true" className="size-4 fill-none" />
              عرض في التقويم
            </button>
            {plan.status !== "archived" ? (
              <button type="button" className="ma-btn ma-btn--primary" onClick={() => onEdit(plan)}>
                <Pencil aria-hidden="true" className="size-4 fill-none" />
                تعديل الخطة
              </button>
            ) : null}
          </div>
        </div>
      )}
    </PlannerDialog>
  );
}
