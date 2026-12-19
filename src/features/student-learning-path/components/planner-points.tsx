"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { PointsButton, PointsUsedUp } from "@/features/student-study-agent/components/points";
import { costOf, pointsText, usePoints } from "@/features/student-study-agent/model/points";
import { studyKeys, type StudyPoints } from "@/lib/api/study";

import type { PlannerEvent } from "../model/stream";

/** A planner message needs this many points to start (the backend's `PATH_MIN`); it may use up to the maximum. */
const PATH_MIN = 5;
const PATH_ACTION = "path";

/**
 * The student's AI points for the planner: the same balance as «ماستري الذكي». `points` is null while the
 * planner is free (nothing is shown then). `blocked`: too few points to send a message.
 */
export function usePlannerPoints() {
  const points = usePoints();
  const queryClient = useQueryClient();
  const refresh = useCallback(() => void queryClient.invalidateQueries({ queryKey: studyKeys.points() }), [queryClient]);
  const charged = points !== null && costOf(points, PATH_ACTION) !== undefined;
  return { points: charged ? points : null, blocked: charged && points.total < PATH_MIN, refresh };
}

/** The error a planner turn ended with, in Arabic. */
export function plannerErrorText(event: Extract<PlannerEvent, { type: "error" }>, fallback: string): string {
  if (event.code === "points_used_up") return "لا تكفي نقاطك لرسالة جديدة للمخطِّط.";
  return event.code === "rejected" ? event.message : fallback;
}

/** «رصيدك: 87 نقطة · الرسالة حوالي 5 نقاط، بحد أقصى 20». */
export function PlannerCost({ points }: { points: StudyPoints }) {
  const cost = costOf(points, PATH_ACTION);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] leading-5 text-fg-muted tabular-nums">
      <PointsButton points={points} />
      {cost ? (
        <span>
          الرسالة حوالي {pointsText(cost.usual)}، بحد أقصى {pointsText(cost.maximum)}
        </span>
      ) : null}
    </div>
  );
}

/** In place of the composer or the build button: not enough points, and how to get more. */
export function PlannerPointsUsedUp({ points }: { points: StudyPoints }) {
  return <PointsUsedUp points={points} />;
}
