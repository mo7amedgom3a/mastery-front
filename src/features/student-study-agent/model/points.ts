"use client";

import { useQuery } from "@tanstack/react-query";

import { studyQueries, type StudyLimits, type StudyPoints } from "@/lib/api/study";
import { formatCount, type ArabicCountForms } from "@/lib/format";

import { artifactKindLabel } from "./copy";

const POINT_FORMS: ArabicCountForms = { one: "نقطة واحدة", two: "نقطتان", few: "نقاط", many: "نقطة" };
export const pointsText = (points: number) => formatCount(points, POINT_FORMS);

/** A message starts with this much, although it may use more. */
const MESSAGE_MIN = 1;

/** The student's points, or null while nothing is charged: then no points are shown anywhere. */
export function usePoints(): StudyPoints | null {
  const { data } = useQuery(studyQueries.points());
  return data?.charging ? data : null;
}

/** What stops a message or an item now: the day's count or the points. Bought points go on past the day's count. */
function blockedBy(left: number, needed: number, points: StudyPoints | null): "day" | "points" | null {
  if (left <= 0 && !(points && points.purchased >= needed)) return "day";
  return points && points.total < needed ? "points" : null;
}

export const messageBlock = (limits: StudyLimits | null, points: StudyPoints | null) => blockedBy(limits?.messages_left ?? 1, MESSAGE_MIN, points);
/** An item starts only when its maximum is there. */
export const itemBlock = (limits: StudyLimits | null, points: StudyPoints | null, kind: string) => blockedBy(limits?.items_left ?? 1, costOf(points, kind)?.maximum ?? 0, points);

export const costOf = (points: StudyPoints | null, action: string) => points?.costs.find((cost) => cost.action === action);

export const actionLabel = (action: string) =>
  action === "message" ? "رسالة" : action === "grading" ? "تصحيح إجابة مكتوبة" : action === "path" ? "رسالة لمخطِّط المسار" : action === "lab_run" ? "معمل بمحادثة حية" : artifactKindLabel(action);

/** One line of the points list: what they were used for, or where they came from. */
export function activityLabel(kind: string, what: string): string {
  if (kind === "charge") return actionLabel(what);
  if (kind === "expiry") return "نقاط انتهت مدتها";
  if (kind === "refund") return "نقاط مستردة";
  if (kind === "adjustment") return "تعديل من فريق الدعم";
  return what === "free" ? "نقاط الشهر المجانية" : what === "plan" ? "نقاط الشهر من باقتك" : what === "pack" ? "نقاط اشتريتها" : "نقاط من فريق ماستري";
}
