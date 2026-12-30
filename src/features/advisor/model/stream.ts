import type { FormAnswer } from "@/components/ui/question-form";
import { ApiError } from "@/lib/api/client";
import { refreshOnce } from "@/lib/auth/client";
import { createRequestId, getClientFingerprint } from "@/lib/customer-tracking";

import type { AdvisorProductFocus, ProductSuggestion } from "./product-focus";
import type { AdvisorEvent } from "./types";

export type StreamRequest = {
  question: string;
  conversationId: string | null;
  locale: "ar" | "en";
  analysisAction?: "recommend_now";
  /** The submitted question form; `question` is the same as text. */
  answers?: FormAnswer[];
  /** The product page's product: the answer then stays on it. */
  product?: AdvisorProductFocus;
  suggestion?: ProductSuggestion;
};

/** A guest used today's typed product questions: signing in lets them ask more. */
export function isGuestLimit(error: unknown): boolean {
  if (!(error instanceof ApiError) || error.status !== 403) return false;
  const detail = error.details.detail;
  return Boolean(detail && typeof detail === "object" && (detail as { code?: unknown }).code === "guest_limit");
}

function post(request: StreamRequest, signal: AbortSignal): Promise<Response> {
  const headers = new Headers({ "Content-Type": "application/json", Accept: "text/event-stream" });
  const fingerprint = getClientFingerprint();
  if (fingerprint) headers.set("X-Client-Fingerprint", fingerprint);
  headers.set("X-Request-ID", createRequestId());
  return fetch("/api/advisor/stream", {
    method: "POST",
    headers,
    body: JSON.stringify({
      question: request.question,
      conversation_id: request.conversationId,
      locale: request.locale,
      analysis_action: request.analysisAction,
      answers: request.answers,
      product: request.product ? { product_type: request.product.type, slug: request.product.slug } : undefined,
      suggestion: request.suggestion,
    }),
    signal,
  });
}

/**
 * Asks the advisor and hands each server-sent event to `onEvent` as it arrives; resolves when the
 * stream ends. Frames are `data: {json}` blocks; the event's `type` is inside the JSON. An expired
 * session is renewed once and the question asked again, as `customerRequest` does.
 */
export async function streamAdvisor(
  request: StreamRequest,
  onEvent: (event: AdvisorEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  let response = await post(request, signal);
  if (response.status === 401 && (await refreshOnce())) response = await post(request, signal);
  if (!response.ok || !response.body) {
    const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
    throw new ApiError(response.status, `advisor stream ${response.status}`, { retryAfter: response.headers.get("Retry-After"), detail: body?.detail });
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
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const data = block
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim())
        .join("\n");
      if (data) {
        try {
          onEvent(JSON.parse(data) as AdvisorEvent);
        } catch {
          // A malformed frame is skipped; the final event still carries the whole answer.
        }
      }
      boundary = buffer.indexOf("\n\n");
    }
  }
}
