import { ApiError } from "@/lib/api/client";
import type { LearningPath } from "@/lib/api/learning-paths";
import { refreshOnce } from "@/lib/auth/client";
import { createRequestId, getClientFingerprint } from "@/lib/customer-tracking";

export type PlannerMode = "build" | "replan";

export type PlannerReply =
  | { kind: "ask"; question: string; options: string[]; purpose: string | null }
  | { kind: "path"; path_id: string; title: string; steps: number }
  | { kind: "message" | "unavailable"; text: string; options?: string[] };

export type PlannerInsight = { kind: string; text: string; evidence?: string | null };

/** Every final reply also carries what the planner understood in this turn. */
export type PlannerFinalReply = PlannerReply & { insights?: PlannerInsight[] };

/** The events `/me/learning-paths/agent/stream` sends to a student (no raw tool data). */
export type PlannerEvent =
  | { type: "run_started"; session_id: string; mode: PlannerMode }
  | { type: "tool_call"; name: string; label: string; step?: number; insights?: PlannerInsight[] }
  | { type: "tool_result"; name: string; ok: boolean; count?: number | null; step?: number }
  | { type: "step"; step?: number }
  | { type: "final"; reply: PlannerFinalReply; path: LearningPath | null }
  | { type: "error"; code: "rejected" | "unavailable" | "failed"; message: string };

export type PlannerRequest = { message: string; sessionId: string; mode: PlannerMode; locale: "ar" | "en" };

function post(request: PlannerRequest, signal: AbortSignal): Promise<Response> {
  const headers = new Headers({ "Content-Type": "application/json", Accept: "text/event-stream" });
  const fingerprint = getClientFingerprint();
  if (fingerprint) headers.set("X-Client-Fingerprint", fingerprint);
  headers.set("X-Request-ID", createRequestId());
  return fetch("/api/learning-path/stream", {
    method: "POST",
    headers,
    body: JSON.stringify({ message: request.message, session_id: request.sessionId, mode: request.mode, locale: request.locale }),
    signal,
  });
}

/**
 * One planner turn: hands each server-sent event to `onEvent` as it arrives and resolves when the
 * stream ends. An expired session is renewed once and the turn sent again.
 */
export async function streamPlannerTurn(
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
