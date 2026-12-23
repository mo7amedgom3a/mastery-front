"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Check } from "lucide-react";
import { useMemo, useState } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { plannerQueries, type PlannerEvent, type PlannerPlan } from "@/lib/api/planner";
import { cn } from "@/lib/cn";

import { GoalsStrip } from "./components/goals-strip";
import type { AddChoice } from "./components/add-menu";
import { DayAgenda } from "./components/day-agenda";
import { ItemEditor, type ItemEditorTarget } from "./components/item-editor";
import { MonthCalendar } from "./components/month-calendar";
import { PlanDetails } from "./components/plan-details";
import { PlanEditor, type PlanEditorTarget } from "./components/plan-editor";
import { PastPlans, PlanStrip } from "./components/plan-strip";
import { ReminderSettings } from "./components/reminder-settings";
import {
  dateFromKey,
  dayKey,
  FILTERS,
  groupByDay,
  isRange,
  monthStart,
  monthWindow,
  SOURCE_META,
  visibleSources,
  type FilterKey,
} from "./model/calendar";

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The student's learning calendar: their own notes, todos, study blocks and plans, laid over the
 * live-diploma sessions and consultations they already have. `?date=YYYY-MM-DD` (reminder emails)
 * opens on that day.
 */
export function PlannerPage() {
  const params = useSearchParams();
  const requested = params.get("date");
  const initialDay = requested && DAY_KEY.test(requested) ? requested : dayKey(new Date());

  const [selectedDay, setSelectedDay] = useState(initialDay);
  const [month, setMonth] = useState(() => monthStart(dateFromKey(initialDay)));
  const [filters, setFilters] = useState<Set<FilterKey>>(() => new Set(FILTERS.map((f) => f.key)));
  const [highlight, setHighlight] = useState<PlannerPlan | null>(null);
  const [itemTarget, setItemTarget] = useState<ItemEditorTarget | null>(null);
  const [planTarget, setPlanTarget] = useState<PlanEditorTarget | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);

  const visibleRange = monthWindow(month);
  const calendar = useQuery({
    ...plannerQueries.calendar(visibleRange),
    placeholderData: keepPreviousData,
  });
  // Every plan, old (archived) ones included: they stay on the calendar and in «الخطط السابقة».
  const plans = useQuery(plannerQueries.allPlans());
  const today = dayKey(new Date());
  const allPlans = plans.data ?? [];
  const openPlans = allPlans.filter((plan) => plan.status !== "archived");
  const pastPlans = allPlans
    .filter((plan) => plan.status !== "active" || plan.ends_on < today)
    .sort((a, b) => b.ends_on.localeCompare(a.ends_on));

  const { dotsByDay, agendaByDay, rangeDays } = useMemo(() => {
    const shown = visibleSources(filters);
    const events = (calendar.data?.events ?? []).filter((e) => shown.has(e.source));
    const ranges = events.filter(isRange);
    const covered = new Set<string>();
    for (const [key] of groupByDay(ranges)) covered.add(key);
    return {
      dotsByDay: groupByDay(events.filter((e) => !isRange(e))),
      agendaByDay: groupByDay(events),
      rangeDays: [...covered].map(dateFromKey),
    };
  }, [calendar.data, filters]);

  const visiblePlans = allPlans.filter((plan) => {
    const first = dayKey(monthStart(month));
    const last = dayKey(new Date(month.getFullYear(), month.getMonth() + 1, 0));
    return plan.ends_on >= first && plan.starts_on <= last;
  });
  const dayEvents: PlannerEvent[] = agendaByDay.get(selectedDay) ?? [];

  const toggleFilter = (key: FilterKey) =>
    setFilters((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const selectPlan = (plan: PlannerPlan | null) => {
    setHighlight(plan);
    if (plan) {
      setSelectedDay(plan.starts_on);
      setMonth(monthStart(dateFromKey(plan.starts_on)));
    }
  };
  const openPlanDetails = (planId: string) => setDetailsId(planId);

  // New entries start today at the earliest: past days are closed (BUG-058).
  const addDay = selectedDay < today ? today : selectedDay;
  const add = (kind: AddChoice) => {
    if (kind === "plan") setPlanTarget({ mode: "create", day: addDay });
    else setItemTarget({ mode: "create", day: addDay, kind, planId: highlight?.plan_id ?? null });
  };

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <GoalsStrip />
      {/* Clear toggle chips: a check and a filled look when on, an outline when off (BUG-062). */}
      <div role="group" aria-label="إظهار في التقويم" className="flex flex-wrap items-center gap-2">
        <span className="me-1 text-sm text-fg-muted">إظهار:</span>
        {FILTERS.map((filter) => {
          const on = filters.has(filter.key);
          const meta = SOURCE_META[filter.sources[0]];
          return (
            <button
              key={filter.key}
              type="button"
              aria-pressed={on}
              onClick={() => toggleFilter(filter.key)}
              className={cn(
                "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium font-[inherit] transition-colors",
                on
                  ? "border-fg bg-fg text-surface hover:bg-fg/85"
                  : "border-line-strong/40 bg-surface text-fg-muted hover:border-fg hover:text-fg",
              )}
            >
              {on ? (
                <Check aria-hidden="true" className="size-4 fill-none" />
              ) : (
                <span aria-hidden="true" className={cn("size-2.5 rounded-full", meta.swatch)} />
              )}
              {filter.label}
            </button>
          );
        })}
      </div>

      {calendar.isError ? (
        <div className="ma-alert ma-alert--warning" role="alert">
          <div>
            <p className="ma-alert__title">تعذّر تحميل التقويم</p>
            <p className="ma-alert__text">تحقّق من اتصالك ثم حدّث الصفحة.</p>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:gap-8">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="rounded-panel border border-line bg-surface p-3">
            {calendar.isPending ? (
              <div role="status">
                <span className="sr-only">جارٍ تحميل التقويم…</span>
                <Skeleton className="h-80" />
              </div>
            ) : (
              <MonthCalendar
                selectedDay={selectedDay}
                onSelectDay={setSelectedDay}
                month={month}
                onMonthChange={(next) => setMonth(monthStart(next))}
                byDay={dotsByDay}
                rangeDays={rangeDays}
                highlight={highlight ? { from: highlight.starts_on, to: highlight.ends_on } : null}
              />
            )}
            {/* What each colour means in the calendar (BUG-063). */}
            <p className="m-0 mt-3 text-xs font-bold text-fg">دليل الألوان</p>
            <ul aria-label="دليل الألوان" className="m-0 mt-1.5 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0 text-xs text-fg-muted">
              {(["todo", "study", "note", "plan", "live_session", "consultation", "goal_deadline"] as const).map((source) => (
                <li key={source} className="flex items-center gap-1.5">
                  <span aria-hidden="true" className={cn("size-2 rounded-full", SOURCE_META[source].swatch)} />
                  {SOURCE_META[source].label}
                </li>
              ))}
              <li className="flex items-center gap-1.5">
                <span aria-hidden="true" className="size-3 rounded-sm bg-fg/8 ring-1 ring-line" />
                ضمن خطة أو دبلومة
              </li>
            </ul>
          </div>
          <PlanStrip
            plans={visiblePlans}
            selectedId={highlight?.plan_id ?? null}
            onSelect={selectPlan}
            onEdit={(plan) => setDetailsId(plan.plan_id)}
          />
          <PastPlans
            plans={pastPlans}
            today={today}
            onOpen={(plan) => {
              selectPlan(plan);
              setDetailsId(plan.plan_id);
            }}
          />
          <ReminderSettings />
        </div>

        <DayAgenda
          day={selectedDay}
          events={dayEvents}
          loading={calendar.isPending}
          onAdd={add}
          onEdit={(event) => setItemTarget({ mode: "edit", event })}
          onEditPlan={openPlanDetails}
        />
      </div>

      {itemTarget ? <ItemEditor target={itemTarget} plans={openPlans} onClose={() => setItemTarget(null)} /> : null}
      {detailsId ? (
        <PlanDetails
          planId={detailsId}
          fallback={allPlans.find((plan) => plan.plan_id === detailsId)}
          today={today}
          onClose={() => setDetailsId(null)}
          onEdit={(plan) => {
            setDetailsId(null);
            setPlanTarget({ mode: "edit", plan });
          }}
          onShowInCalendar={(plan) => {
            setDetailsId(null);
            selectPlan(plan);
          }}
        />
      ) : null}
      {planTarget ? (
        <PlanEditor
          target={planTarget}
          onClose={() => {
            setPlanTarget(null);
            setHighlight(null);
          }}
        />
      ) : null}
    </div>
  );
}
