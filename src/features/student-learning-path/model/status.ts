/**
 * One status vocabulary for every path surface (hub, detail, builder, compare). The backend has a few
 * more states (`superseded`); the student only ever sees these six.
 */
export type PathUiStatus = "draft" | "suggested" | "active" | "paused" | "completed" | "archived";

export const PATH_UI_STATUS: Record<PathUiStatus, { label: string; tone: "accent" | "green" | "muted" | "coral" | "outline" }> = {
  draft: { label: "مسودة", tone: "outline" },
  suggested: { label: "مقترح", tone: "outline" },
  active: { label: "نشط", tone: "accent" },
  paused: { label: "متوقف مؤقتًا", tone: "coral" },
  completed: { label: "مكتمل", tone: "green" },
  archived: { label: "مؤرشف", tone: "muted" },
};

export function pathUiStatus(status: string): PathUiStatus {
  switch (status) {
    case "draft":
      return "draft";
    case "proposed":
      return "suggested";
    case "active":
      return "active";
    case "paused":
      return "paused";
    case "completed":
      return "completed";
    default:
      return "archived";
  }
}

/** The path the student follows (one at a time). */
export const isRunning = (status: string) => status === "active" || status === "paused";

/** A path the student can still change: a draft, a suggestion, or the running one (edited as a draft). */
export const isEditable = (status: string) => status === "draft" || status === "proposed" || isRunning(status);

/** The hub's switcher groups. */
export type HubGroup = "active" | "suggested" | "archived";

export const HUB_GROUP_LABELS: Record<HubGroup, string> = {
  active: "نشط الآن",
  suggested: "مقترحات",
  archived: "مؤرشفة",
};

export function hubGroupOf(status: string): HubGroup {
  if (isRunning(status)) return "active";
  if (status === "draft" || status === "proposed") return "suggested";
  return "archived";
}

/** A stage as the student reads it. */
export type PhaseUiStatus = "upcoming" | "current" | "done";

export const PHASE_UI_STATUS: Record<PhaseUiStatus, string> = {
  upcoming: "لم تبدأ",
  current: "الحالية",
  done: "مكتملة",
};
