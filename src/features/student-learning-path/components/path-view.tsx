"use client";

import { useMemo, useState } from "react";

import type { OfferPlan } from "@/features/subscriptions/model/plan-offer";
import type { LearningPath } from "@/lib/api/learning-paths";

import { nextPurchasePhase } from "../model/labels";
import { monthsToAfford, remainingCostInBudgetCurrency, reschedule } from "../model/schedule";
import { PathRail, type WhatIf } from "./path-rail";
import { PathRoadmap } from "./path-roadmap";

export type PathActions = {
  /** The action running on THIS path (its button shows a spinner). */
  busy: "accept" | "cart" | "archive" | "plan" | null;
  /** The phase being added to the cart, when `busy` is "cart". */
  busyPhase: number | null;
  /** Any action running on the page: every button waits. */
  locked: boolean;
  onAccept: () => void;
  onBuyPhase: (phase: number) => void;
  /** Opens the planner chat, with `draft` typed in when given (the what-if preview). */
  onReplan: (draft?: string) => void;
  onArchive: () => void;
  /** After subscribing: picks the path's plan-covered courses into the subscription. */
  onAddPlanCourses: () => void;
};

/**
 * The student's path as a two-column workspace: the phase roadmap (main column) and a sticky rail
 * with progress, pace/budget/cost and the actions. Below `lg` the rail comes first, then the roadmap.
 */
export function PathView({ path, actions, offerPlans }: { path: LearningPath; actions: PathActions; offerPlans: readonly OfferPlan[] }) {
  const [hours, setHours] = useState<number | null>(path.weekly_hours ?? null);
  const [budget, setBudget] = useState<number | null>(path.budget?.monthly ?? null);

  const saved = useMemo(() => reschedule(path, path.weekly_hours ?? null), [path]);
  const preview = useMemo(() => reschedule(path, hours), [path, hours]);
  const cost = useMemo(() => remainingCostInBudgetCurrency(path), [path]);
  const buyPhase = path.status === "active" ? nextPurchasePhase(path.steps) : null;

  const whatIf: WhatIf = {
    hours,
    budget,
    setHours,
    setBudget,
    reset: () => {
      setHours(path.weekly_hours ?? null);
      setBudget(path.budget?.monthly ?? null);
    },
    savedFinish: saved.finish,
    previewFinish: preview.finish,
    months: budget !== null ? monthsToAfford(cost, budget) : null,
  };

  return (
    <article aria-labelledby={`learning-path-${path.path_id}`} className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)] lg:gap-6">
      <aside
        aria-label="ملخص المسار"
        className="lg:sticky lg:top-[calc(var(--header-h)+1rem)] lg:order-last lg:max-h-[calc(100dvh-var(--header-h)-2rem)] lg:overflow-y-auto lg:overscroll-contain"
      >
        <PathRail path={path} whatIf={whatIf} actions={{ ...actions, buyPhase }} offerPlans={offerPlans} />
      </aside>
      <PathRoadmap
        path={path}
        schedule={preview}
        actions={{
          buyingPhase: actions.busy === "cart" ? actions.busyPhase : null,
          locked: actions.locked,
          onBuyPhase: path.status === "active" ? actions.onBuyPhase : null,
        }}
      />
    </article>
  );
}
