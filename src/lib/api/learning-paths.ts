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
} as const;

export const learningPathKeys = {
  all: ["learning-paths"] as const,
  home: () => [...learningPathKeys.all, "home"] as const,
  path: (pathId: string) => [...learningPathKeys.all, "path", pathId] as const,
  memory: () => [...learningPathKeys.all, "memory"] as const,
};

export function getLearningPathHome(options?: AuthenticatedRequestOptions): Promise<LearningPathHome> {
  return customerRequest<LearningPathHome>("GET", learningPathPaths.home, withAuthCookies(options));
}

export function getLearningPath(pathId: string, options?: AuthenticatedRequestOptions): Promise<LearningPath> {
  return customerRequest<LearningPath>("GET", learningPathPaths.path, { ...withAuthCookies(options), path: { path_id: pathId } });
}

/** Starts the path: active, offer created (or sent for review), steps added to the planner. */
export function acceptLearningPath(pathId: string): Promise<LearningPathAccept> {
  return customerRequest<LearningPathAccept>("POST", learningPathPaths.accept, { ...withAuthCookies(), path: { path_id: pathId } });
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

export const learningPathQueries = {
  home: (context?: ApiRequestContext) =>
    queryOptions({
      queryKey: learningPathKeys.home(),
      queryFn: ({ signal }) => getLearningPathHome({ signal, context }),
      staleTime: 30_000,
    }),
  memory: () =>
    queryOptions({
      queryKey: learningPathKeys.memory(),
      queryFn: ({ signal }) => getLearningPathMemory({ signal }),
      staleTime: 30_000,
    }),
};
