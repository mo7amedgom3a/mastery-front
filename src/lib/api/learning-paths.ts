import { queryOptions } from "@tanstack/react-query";

import type { ApiRequestContext } from "@/lib/api/client";
import { customerRequest, withAuthCookies, type AuthenticatedRequestOptions } from "@/lib/api/customers";
import type { RequestBody, SuccessResponse } from "@/lib/api/operation-types";

export type LearningPathHome = SuccessResponse<"learning_paths_home">;
export type LearningPath = SuccessResponse<"learning_paths_get">;
export type LearningPathStep = LearningPath["steps"][number];
export type LearningPathPhase = LearningPath["phases"][number];
export type LearningPathOffer = NonNullable<LearningPath["offer"]>;
export type LearningPathSummary = LearningPathHome["history"][number];
export type LearningPathAccept = SuccessResponse<"learning_paths_accept">;
export type LearningPathCart = SuccessResponse<"learning_paths_fill_cart">;
export type LearningPathPlanCourses = SuccessResponse<"learning_paths_plan_courses">;
export type LearningPathPlan = NonNullable<LearningPath["subscription_plan"]>;
export type LearningPathTurnRequest = RequestBody<"learning_paths_agent_stream">;
export type LearningPathInsight = NonNullable<LearningPath["insights"]>[number];
export type LearningPathConversation = SuccessResponse<"learning_paths_conversation">;
export type LearningPathMessage = LearningPathConversation["messages"][number];
export type LearningPathMemory = SuccessResponse<"learning_paths_memory">;
export type LearningPathMemoryItem = LearningPathMemory["items"][number];
export type LearningPathForget = SuccessResponse<"learning_paths_forget">;
export type LearningPathPricing = LearningPath["pricing"];
export type LearningPathSaved = NonNullable<LearningPathHome["saved"]>[number];
export type LearningPathEditOp = RequestBody<"learning_paths_edit">["ops"][number];
export type LearningPathEditResult = SuccessResponse<"learning_paths_edit">;
export type LearningPathChange = LearningPathEditResult["changes"][number];
export type LearningPathBudgetWarning = LearningPathEditResult["warnings"][number];
export type LearningPathPublishMode = RequestBody<"learning_paths_publish">["mode"];
export type LearningPathSuggestion = SuccessResponse<"learning_paths_suggestions">["items"][number];
export type LearningPathSuggestionKind = "course" | "consultation";
export type LearningPathScheduleState = SuccessResponse<"learning_paths_schedule">;
export type LearningPathSchedule = NonNullable<LearningPathScheduleState["schedule"]>;
export type LearningPathWeekGoal = NonNullable<LearningPathScheduleState["week"]>;
export type LearningPathScheduleRequest = RequestBody<"learning_paths_schedule_save">;
export type LearningPathScheduleSlot = LearningPathScheduleRequest["slots"][number];
/** Slots chosen on a suggestion or draft (by the planner agent or the student), put on the calendar at start. */
export type LearningPathPendingSchedule = NonNullable<LearningPath["pending_schedule"]>;
export type LearningPathSchedulePreview = SuccessResponse<"learning_paths_schedule_preview">;
export type LearningPathScheduleSaved = SuccessResponse<"learning_paths_schedule_save">;

const learningPathPaths = {
  home: "/api/v1/me/learning-paths",
  path: "/api/v1/me/learning-paths/{path_id}",
  accept: "/api/v1/me/learning-paths/{path_id}/accept",
  archive: "/api/v1/me/learning-paths/{path_id}/archive",
  cart: "/api/v1/me/learning-paths/{path_id}/cart",
  planCourses: "/api/v1/me/learning-paths/{path_id}/plan-courses",
  conversation: "/api/v1/me/learning-paths/conversation",
  memory: "/api/v1/me/learning-paths/memory",
  memoryItem: "/api/v1/me/learning-paths/memory/{memory_id}",
  draft: "/api/v1/me/learning-paths/{path_id}/draft",
  edits: "/api/v1/me/learning-paths/{path_id}/edits",
  publish: "/api/v1/me/learning-paths/{path_id}/publish",
  pause: "/api/v1/me/learning-paths/{path_id}/pause",
  resume: "/api/v1/me/learning-paths/{path_id}/resume",
  suggestions: "/api/v1/me/learning-paths/{path_id}/suggestions",
  schedule: "/api/v1/me/learning-paths/{path_id}/schedule",
  schedulePreview: "/api/v1/me/learning-paths/{path_id}/schedule/preview",
} as const;

export const learningPathKeys = {
  all: ["learning-paths"] as const,
  home: () => [...learningPathKeys.all, "home"] as const,
  path: (pathId: string) => [...learningPathKeys.all, "path", pathId] as const,
  memory: () => [...learningPathKeys.all, "memory"] as const,
  schedule: (pathId: string) => [...learningPathKeys.all, "schedule", pathId] as const,
  suggestions: (pathId: string, params: SuggestionParams) => [...learningPathKeys.all, "suggestions", pathId, params] as const,
};

export type SuggestionParams = { kind: LearningPathSuggestionKind; phase?: number; stepId?: string; limit?: number };

export function getLearningPathHome(options?: AuthenticatedRequestOptions): Promise<LearningPathHome> {
  return customerRequest<LearningPathHome>("GET", learningPathPaths.home, withAuthCookies(options));
}

export function getLearningPath(pathId: string, options?: AuthenticatedRequestOptions): Promise<LearningPath> {
  return customerRequest<LearningPath>("GET", learningPathPaths.path, { ...withAuthCookies(options), path: { path_id: pathId } });
}

/** Starts the path: active, offer created (or sent for review), steps added to the planner. */
/** Starts the path. `addToCalendar`: put its weekly study slots (if it carries some) on the calendar. */
export function acceptLearningPath(pathId: string, addToCalendar = true): Promise<LearningPathAccept> {
  return customerRequest<LearningPathAccept>("POST", learningPathPaths.accept, {
    ...withAuthCookies(),
    path: { path_id: pathId },
    body: { add_to_calendar: addToCalendar },
  });
}

export function archiveLearningPath(pathId: string): Promise<LearningPath> {
  return customerRequest<LearningPath>("POST", learningPathPaths.archive, { ...withAuthCookies(), path: { path_id: pathId } });
}

/** Adds the path's products the student lacks (phases up to `phase`) to the account cart. */
export function fillLearningPathCart(pathId: string, phase: number): Promise<LearningPathCart> {
  return customerRequest<LearningPathCart>("POST", learningPathPaths.cart, {
    ...withAuthCookies(),
    path: { path_id: pathId },
    body: { phase },
  });
}

/** After subscribing to the plan the path recommends: picks the path's covered courses into the subscription. */
export function addLearningPathPlanCourses(pathId: string): Promise<LearningPathPlanCourses> {
  return customerRequest<LearningPathPlanCourses>("POST", learningPathPaths.planCourses, {
    ...withAuthCookies(),
    path: { path_id: pathId },
  });
}

/** The latest planner conversation (or one session), so the chat picks up where the student left it. */
export function getLearningPathConversation(sessionId?: string, options?: AuthenticatedRequestOptions): Promise<LearningPathConversation> {
  return customerRequest<LearningPathConversation>("GET", learningPathPaths.conversation, {
    ...withAuthCookies(options),
    query: sessionId ? { session_id: sessionId } : undefined,
  });
}

/** What the planner remembers about the student across conversations. */
export function getLearningPathMemory(options?: AuthenticatedRequestOptions): Promise<LearningPathMemory> {
  return customerRequest<LearningPathMemory>("GET", learningPathPaths.memory, withAuthCookies(options));
}

export function forgetLearningPathMemory(memoryId: string): Promise<LearningPathForget> {
  return customerRequest<LearningPathForget>("DELETE", learningPathPaths.memoryItem, { ...withAuthCookies(), path: { memory_id: memoryId } });
}

export function forgetAllLearningPathMemory(): Promise<LearningPathForget> {
  return customerRequest<LearningPathForget>("DELETE", learningPathPaths.memory, withAuthCookies());
}

/** A copy of a running path to edit (or the one already open); proposals and drafts come back as they are. */
export function forkLearningPathDraft(pathId: string): Promise<LearningPath> {
  return customerRequest<LearningPath>("POST", learningPathPaths.draft, { ...withAuthCookies(), path: { path_id: pathId } });
}

/**
 * Applies the student's edits (or the AI's, after the student approves its preview). A running path is
 * copied into a draft first, so the returned path can have another id. `revision` guards against a stale page.
 */
export function editLearningPath(
  pathId: string,
  ops: LearningPathEditOp[],
  revision?: number,
  source: "student" | "agent_edit" = "student",
): Promise<LearningPathEditResult> {
  return customerRequest<LearningPathEditResult>("POST", learningPathPaths.edits, {
    ...withAuthCookies(),
    path: { path_id: pathId },
    body: { ops, revision: revision ?? null, source },
  });
}

/** A draft either replaces the running path (`replace`) or is kept as a saved suggestion (`save_new`). */
export function publishLearningPathDraft(pathId: string, mode: LearningPathPublishMode): Promise<LearningPathAccept> {
  return customerRequest<LearningPathAccept>("POST", learningPathPaths.publish, {
    ...withAuthCookies(),
    path: { path_id: pathId },
    body: { mode },
  });
}

/** Deletes a draft the student made; the running path is untouched. */
export function discardLearningPathDraft(pathId: string): Promise<void> {
  return customerRequest<void>("DELETE", learningPathPaths.path, { ...withAuthCookies(), path: { path_id: pathId } });
}

export function pauseLearningPath(pathId: string): Promise<LearningPath> {
  return customerRequest<LearningPath>("POST", learningPathPaths.pause, { ...withAuthCookies(), path: { path_id: pathId } });
}

export function resumeLearningPath(pathId: string): Promise<LearningPath> {
  return customerRequest<LearningPath>("POST", learningPathPaths.resume, { ...withAuthCookies(), path: { path_id: pathId } });
}

/** Consultations that fit the path (or a phase), or alternatives to one step; the path's own products are left out. */
export function getLearningPathSuggestions(pathId: string, params: SuggestionParams, options?: AuthenticatedRequestOptions): Promise<LearningPathSuggestion[]> {
  return customerRequest<SuccessResponse<"learning_paths_suggestions">>("GET", learningPathPaths.suggestions, {
    ...withAuthCookies(options),
    path: { path_id: pathId },
    query: { kind: params.kind, phase: params.phase ?? null, step_id: params.stepId ?? null, limit: params.limit ?? 6 },
  }).then((response) => response.items);
}

/** The path's weekly study slots (null until scheduled), this week's goal and the next session. */
export function getLearningPathSchedule(pathId: string, options?: AuthenticatedRequestOptions): Promise<LearningPathScheduleState> {
  return customerRequest<LearningPathScheduleState>("GET", learningPathPaths.schedule, { ...withAuthCookies(options), path: { path_id: pathId } });
}

/** What the slots would do (sessions, weekly time, finish date, step dates); nothing is saved. */
export function previewLearningPathSchedule(pathId: string, body: LearningPathScheduleRequest, signal?: AbortSignal): Promise<LearningPathSchedulePreview> {
  return customerRequest<LearningPathSchedulePreview>("POST", learningPathPaths.schedulePreview, {
    ...withAuthCookies({ signal }),
    path: { path_id: pathId },
    body,
  });
}

/** Lays the path out on the weekly slots: timed sessions on the calendar, reminders, goal and check-ins. */
export function saveLearningPathSchedule(pathId: string, body: LearningPathScheduleRequest): Promise<LearningPathScheduleSaved> {
  return customerRequest<LearningPathScheduleSaved>("PUT", learningPathPaths.schedule, { ...withAuthCookies(), path: { path_id: pathId }, body });
}

/** Back to one whole-day block per step; the slots and their reminders stop. */
export function clearLearningPathSchedule(pathId: string): Promise<LearningPathScheduleSaved> {
  return customerRequest<LearningPathScheduleSaved>("DELETE", learningPathPaths.schedule, { ...withAuthCookies(), path: { path_id: pathId } });
}

export const learningPathQueries = {
  home: (context?: ApiRequestContext) =>
    queryOptions({
      queryKey: learningPathKeys.home(),
      queryFn: ({ signal }) => getLearningPathHome({ signal, context }),
      staleTime: 30_000,
    }),
  path: (pathId: string, context?: ApiRequestContext) =>
    queryOptions({
      queryKey: learningPathKeys.path(pathId),
      queryFn: ({ signal }) => getLearningPath(pathId, { signal, context }),
      staleTime: 15_000,
    }),
  suggestions: (pathId: string, params: SuggestionParams) =>
    queryOptions({
      queryKey: learningPathKeys.suggestions(pathId, params),
      queryFn: ({ signal }) => getLearningPathSuggestions(pathId, params, { signal }),
      staleTime: 60_000,
    }),
  schedule: (pathId: string, context?: ApiRequestContext) =>
    queryOptions({
      queryKey: learningPathKeys.schedule(pathId),
      queryFn: ({ signal }) => getLearningPathSchedule(pathId, { signal, context }),
      staleTime: 30_000,
    }),
  memory: () =>
    queryOptions({
      queryKey: learningPathKeys.memory(),
      queryFn: ({ signal }) => getLearningPathMemory({ signal }),
      staleTime: 30_000,
    }),
};
