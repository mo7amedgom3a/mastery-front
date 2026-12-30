import type { FormQuestion } from "@/components/ui/question-form";
import { ApiError } from "@/lib/api/client";
import type { LearningPath, LearningPathChange, LearningPathEditOp, LearningPathScheduleRequest } from "@/lib/api/learning-paths";
import { refreshOnce } from "@/lib/auth/client";
import { createRequestId, getClientFingerprint } from "@/lib/customer-tracking";
import { trackAi } from "@/lib/observability/behavior";

export type PlannerMode = "build" | "replan" | "edit";

export type PlannerReply =
  | { kind: "ask"; question: string; options: string[]; purpose: string | null; questions?: FormQuestion[] }
  | { kind: "path"; path_id: string; title: string; steps: number }
  /** A preview of precise changes to one path; nothing is saved until the student applies `ops`. */
  | {
      kind: "edit";
      text: string;
      path_id: string;
      ops: LearningPathEditOp[];
      changes: LearningPathChange[];
      before_total: number;
      after_total: number;
      /** New weekly study slots for the path's calendar sessions (stored shape, applied with the edit). */
      schedule?: LearningPathScheduleRequest;
      schedule_preview?: { sessions: number; weekly_minutes: number; sessions_per_week: number; finish: string | null } | null;
      /** Take the timed sessions off the calendar. */
      unschedule?: boolean;
    }
  | { kind: "message" | "unavailable"; text: string; options?: string[] };

export type PlannerInsight = { kind: string; text: string; evidence?: string | null };

/** The needs analysis so far: what the planner knows about the student and what it still needs. */
export type PlannerBrief = {
  goal?: string | null;
  current_level?: string | null;
  role_context?: string | null;
  weaknesses?: string[];
  root_causes?: string[];
  strengths?: string[];
  weekly_hours?: string | null;
  deadline?: string | null;
  preferred_format?: string | null;
  prior_learning?: string | null;
  success_measure?: string | null;
  declined?: string[];
  questions_asked?: number;
  missing_required?: string[];
  missing_optional?: string[];
  complete?: boolean;
  may_build?: boolean;
};

/** Every final reply also carries what the planner understood in this turn, and the needs analysis so far. */
export type PlannerFinalReply = PlannerReply & { insights?: PlannerInsight[]; brief?: PlannerBrief; context?: PlannerMemoryContext };

/** Set once the conversation was long enough to be summarised: from `first_kept` on, the planner reads it word for word. */
export type PlannerMemoryContext = { summarized: boolean; summary_version: number; first_kept: string };

/** The events `/me/learning-paths/agent/stream` sends to a student (no raw tool data). */
export type PlannerEvent =
  | { type: "run_started"; session_id: string; mode: PlannerMode }
  | { type: "tool_call"; name: string; label: string; step?: number; insights?: PlannerInsight[] }
  | { type: "tool_result"; name: string; ok: boolean; count?: number | null; step?: number }
  | { type: "step"; step?: number }
  | { type: "final"; reply: PlannerFinalReply; path: LearningPath | null }
  | { type: "error"; code: "rejected" | "unavailable" | "failed"; message: string }
  /** Too few AI points for a planner message (in points; `needed` is what a message needs to start). */
  | { type: "error"; code: "points_used_up"; message: string; needed: number; available: number };

export type PlannerRequest = {
  message: string;
  sessionId: string;
  mode: PlannerMode;
  locale: "ar" | "en";
  /** The path an "edit" turn changes. */
  pathId?: string;
  /** Skip the remaining needs-analysis questions and build with what the planner knows. */
  action?: "build_now";
};

function post(request: PlannerRequest, signal: AbortSignal): Promise<Response> {
  const headers = new Headers({ "Content-Type": "application/json", Accept: "text/event-stream" });
  const fingerprint = getClientFingerprint();
  if (fingerprint) headers.set("X-Client-Fingerprint", fingerprint);
  headers.set("X-Request-ID", createRequestId());
  return fetch("/api/learning-path/stream", {
    method: "POST",
    headers,
    body: JSON.stringify({
      message: request.message,
      session_id: request.sessionId,
      mode: request.mode,
      locale: request.locale,
      ...(request.action ? { action: request.action } : {}),
      ...(request.pathId ? { path_id: request.pathId } : {}),
    }),
    signal,
  });
}

/** One planner turn, from the chat, the wizard or the edit box; counted in PostHog without its text. */
export async function streamPlannerTurn(
  request: PlannerRequest,
  onEvent: (event: PlannerEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const context = { conversation_id: request.sessionId, surface: request.mode };
  const startedAt = Date.now();
  let outcome = "failed";
  trackAi("ai_message_sent", "learning_path", context);
  try {
    await runTurn(
      request,
      (event) => {
        if (event.type === "final") outcome = event.reply.kind;
        else if (event.type === "error") {
          outcome = event.code;
          if (event.code === "points_used_up") trackAi("ai_points_used_up", "learning_path", context);
        }
        onEvent(event);
      },
      signal,
    );
  } finally {
    const status = signal.aborted && outcome === "failed" ? "cancelled" : outcome;
    trackAi("ai_reply_received", "learning_path", { ...context, status, duration_ms: Date.now() - startedAt });
  }
}

/**
 * Hands each server-sent event to `onEvent` as it arrives and resolves when the
 * stream ends. An expired session is renewed once and the turn sent again.
 */
async function runTurn(
  request: PlannerRequest,
  onEvent: (event: PlannerEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  let response = await post(request, signal);
  if (response.status === 401 && (await refreshOnce())) response = await post(request, signal);
  if (!response.ok || !response.body) {
    throw new ApiError(response.status, `learning path stream ${response.status}`, { retryAfter: response.headers.get("Retry-After") });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const data = buffer
        .slice(0, boundary)
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim())
        .join("\n");
      buffer = buffer.slice(boundary + 2);
      if (data) {
        try {
          onEvent(JSON.parse(data) as PlannerEvent);
        } catch {
          // A malformed frame is skipped; `final` still carries the whole reply.
        }
      }
      boundary = buffer.indexOf("\n\n");
    }
  }
}
