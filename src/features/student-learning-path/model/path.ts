import type { LearningPath, LearningPathStep } from "@/lib/api/learning-paths";

import { type PhaseUiStatus } from "./status";

export const STEP_FORMS = { one: "خطوة واحدة", two: "خطوتان", few: "خطوات", many: "خطوة" } as const;
export const COURSE_FORMS = { one: "دورة واحدة", two: "دورتان", few: "دورات", many: "دورة" } as const;
export const ITEM_FORMS = { one: "منتج واحد", two: "منتجان", few: "منتجات", many: "منتجًا" } as const;
export const STAGE_FORMS = { one: "مرحلة واحدة", two: "مرحلتان", few: "مراحل", many: "مرحلة" } as const;
export const MONTH_FORMS = { one: "شهر واحد", two: "شهران", few: "أشهر", many: "شهرًا" } as const;

export const isDone = (step: LearningPathStep) => step.status === "done" || step.status === "skipped";
export const isStarted = (step: LearningPathStep) => step.status === "in_progress" || step.progress_percent > 0;

/** The steps that count: the ones the student kept in the path. */
export function countedSteps(path: Pick<LearningPath, "steps">): LearningPathStep[] {
  return path.steps.filter((step) => step.included);
}

export function doneCount(path: Pick<LearningPath, "steps">): number {
  return countedSteps(path).filter(isDone).length;
}

export type Stage = {
  phase: number;
  steps: LearningPathStep[];
  status: PhaseUiStatus;
  starts_on: string | null;
  ends_on: string | null;
  /** What this stage still costs (offer price), from the server's pricing. */
  offer_total: number;
};

/** The path's stages in order, each with its steps and where the student is. */
export function stagesOf(path: LearningPath): Stage[] {
  const phases = [...new Set(path.steps.map((step) => step.phase))].sort((a, b) => a - b);
  const byPhase = new Map(path.phases.map((phase) => [phase.phase, phase]));
  let currentFound = false;
  return phases.map((phase) => {
    const steps = path.steps.filter((step) => step.phase === phase).sort((a, b) => a.position - b.position);
    const counted = steps.filter((step) => step.included);
    const done = counted.length > 0 && counted.every(isDone);
    let status: PhaseUiStatus = done ? "done" : "upcoming";
    if (!done && !currentFound) {
      status = "current";
      currentFound = true;
    }
    const info = byPhase.get(phase);
    return {
      phase,
      steps,
      status,
      starts_on: info?.starts_on ?? null,
      ends_on: info?.ends_on ?? null,
      offer_total: info?.offer_total ?? 0,
    };
  });
}

/** The step the student should do next: the first counted step that is not finished. */
export function nextStep(path: LearningPath): LearningPathStep | null {
  return [...countedSteps(path)].sort((a, b) => a.position - b.position).find((step) => !isDone(step)) ?? null;
}

/** "First step of the path" as a 1-based number in reading order, for references like «الخطوة ٣». */
export function stepNumbers(path: LearningPath): Map<string, number> {
  const ordered = [...path.steps].sort((a, b) => a.position - b.position);
  return new Map(ordered.map((step, index) => [step.step_id, index + 1]));
}

/** The step needs buying (it is in the path, priced, not owned and not covered by the student's plan). */
export const needsBuying = (step: LearningPathStep) => step.included && step.purchasable && !step.owned && !step.via_plan && !isDone(step);

/** Steps that come along when a running path is replaced by an edited copy (finished or started). */
export function carriedOver(path: LearningPath): number {
  return countedSteps(path).filter((step) => isDone(step) || isStarted(step)).length;
}

/** Remembers that the student has seen a path's "why" once, so it opens only the first time. */
export const whySeenKey = (pathId: string) => `lp-why-seen:${pathId}`;
