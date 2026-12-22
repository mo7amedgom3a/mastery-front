import { ApiError } from "@/lib/api/client";
import { refreshExpertOnce } from "@/lib/auth/expert-client";

export type CopilotPage = "profile" | "page" | "blog" | "blog_list" | "products" | "consultation_page";

export type CopilotContext = { page: CopilotPage | null; post_id?: string | null; draft_id?: string | null; product_id?: string | null };

export type ChangedDraft = {
  target_type: "profile" | "page_document" | "blog_post" | "product_page";
  target_id: string | null;
  change_request_id: string;
  title: string;
};

/** The events `/experts/me/agent/turns` sends (no raw tool data). */
export type CopilotEvent =
  | { type: "run_started" }
  /** First event: the server conversation this turn belongs to (a new one when none was sent). */
  | { type: "conversation"; conversation_id: string }
  /** Older turns were folded into the summary; `first_kept` is the oldest turn still kept word for word. */
  | { type: "context_compacted"; summary_version: number; first_kept: string | null }
  | { type: "thought"; text: string; step?: number }
  | { type: "tool_call"; id: string; name: string; label: string; step?: number }
  | { type: "tool_result"; id: string; name: string; ok: boolean; message?: string; changed?: ChangedDraft; step?: number }
  | {
      type: "final";
      text: string;
      suggestions: string[];
      question: { question: string; options: string[] } | null;
      changed: ChangedDraft[];
      stop_reason: string;
      conversation_id: string | null;
      turn_id: string | null;
      context?: { summary_version: number; first_kept: string | null };
    }
  | { type: "error"; code: "daily_limit" | "unavailable" | "failed" | "not_found"; message: string };

export type CopilotTurn = {
  message: string;
  conversation_id: string | null;
  history: { role: "user" | "assistant"; content: string }[];
  context: CopilotContext;
};

function post(turn: CopilotTurn, signal: AbortSignal): Promise<Response> {
  return fetch("/api/expert/agent", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(turn),
    signal,
  });
}

/**
 * One assistant turn: hands each server-sent event to `onEvent` as it arrives and resolves when
 * the stream ends. An expired expert session is renewed once and the turn sent again.
 */
export async function streamCopilotTurn(turn: CopilotTurn, onEvent: (event: CopilotEvent) => void, signal: AbortSignal) {
  let response = await post(turn, signal);
  if (response.status === 401 && (await refreshExpertOnce())) response = await post(turn, signal);
  if (!response.ok || !response.body) throw new ApiError(response.status, `expert assistant ${response.status}`);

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
          onEvent(JSON.parse(data) as CopilotEvent);
        } catch {
          // A malformed frame is skipped; `final` carries the whole reply.
        }
      }
      boundary = buffer.indexOf("\n\n");
    }
  }
}
