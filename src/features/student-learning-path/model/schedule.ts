import type { LearningPath, LearningPathPhase, LearningPathStep } from "@/lib/api/learning-paths";

/** A step's dates as the page shows them: the saved schedule, or the "what-if" preview. */
export type StepDates = { start: string | null; end: string | null };

export type Schedule = {
  steps: ReadonlyMap<string, StepDates>;
  phaseStarts: ReadonlyMap<number, string | null>;
  /** The last step's end date: when the path finishes at this pace. */
  finish: string | null;
};

const DAY_MS = 86_400_000;

function toDay(iso: string): number {
  return Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / DAY_MS;
}

function fromDay(day: number): string {
  return new Date(Math.round(day) * DAY_MS).toISOString().slice(0, 10);
}

export const isFinished = (step: LearningPathStep) => step.status === "done" || step.status === "skipped";

/**
 * The path's schedule at `hours` a week. The saved dates were planned at `path.weekly_hours`; at
 * another pace every date still ahead stretches or shrinks around the first unfinished step's start,
 * so finished steps keep their dates. A local preview only: saving a new pace is a re-plan.
 */
export function reschedule(path: LearningPath, hours: number | null): Schedule {
  const base = path.weekly_hours;
  const factor = base && hours && hours > 0 ? base / hours : 1;
  const starts = path.steps.filter((step) => !isFinished(step) && step.target_start).map((step) => toDay(step.target_start as string));
  const anchor = starts.length > 0 ? Math.min(...starts) : null;

  const shift = (iso: string | null | undefined): string | null => {
    if (!iso) return null;
    if (factor === 1 || anchor === null) return iso;
    const day = toDay(iso);
    return day < anchor ? iso : fromDay(anchor + (day - anchor) * factor);
  };

  const steps = new Map<string, StepDates>();
  let finish: string | null = null;
  for (const step of path.steps) {
    const dates = isFinished(step)
      ? { start: step.target_start ?? null, end: step.target_end ?? null }
      : { start: shift(step.target_start), end: shift(step.target_end) };
    steps.set(step.step_id, dates);
    const last = dates.end ?? dates.start;
    if (last && (!finish || last > finish)) finish = last;
  }
  const phaseStarts = new Map<number, string | null>(path.phases.map((phase: LearningPathPhase) => [phase.phase, shift(phase.starts_on)]));
  return { steps, phaseStarts, finish };
}

/** What the student still pays for the path, in their budget's currency when the planner converted it. */
export function remainingCostInBudgetCurrency(path: LearningPath): number | null {
  if (!path.budget) return null;
  let total = 0;
  for (const phase of path.phases) {
    if (phase.offer_total <= 0) continue;
    const converted = phase.offer_total_in_budget_currency ?? (path.budget.currency === path.currency_code ? phase.offer_total : null);
    if (converted == null) return null;
    total += converted;
  }
  return total;
}

/** Months of budget the remaining cost needs (0 when nothing is left to buy). */
export function monthsToAfford(cost: number | null, monthly: number): number | null {
  if (cost == null) return null;
  if (cost <= 0) return 0;
  if (monthly <= 0) return null;
  return Math.ceil(cost / monthly);
}
