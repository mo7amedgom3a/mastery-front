import { ApiError } from "@/lib/api/client";
import { refreshOnce } from "@/lib/auth/client";

import { ANONYMOUS_HEADER, getAnonymousLabId } from "../anonymous";
import { getLabTransport } from "../client";
import type { LabAiHistory, LabAiTurn, LabAiTurnEvent } from "../contract";
import { labPaths } from "../endpoints";

/**
 * Why a message to a live character got no answer. `points_used_up`: too few AI points;
 * `ai_sign_in_required`: live AI is for signed-in learners; `ai_unavailable`: nothing was counted,
 * the same message can be sent again; `conflict`: the conversation is over (its length, a closed run).
 */
export type LabAiErrorCode = "points_used_up" | "ai_sign_in_required" | "ai_unavailable" | "conflict" | "gone" | "failed";

export class LabAiError extends Error {
  constructor(
    public readonly code: LabAiErrorCode,
    message: string,
    public readonly details: { status?: number; needed?: number; available?: number } = {},
  ) {
    super(message);
    this.name = "LabAiError";
  }
}

const MESSAGES: Record<LabAiErrorCode, string> = {
  points_used_up: "لا تكفي نقاطك لمتابعة المحادثة الحية.",
  ai_sign_in_required: "المحادثة الحية للمسجّلين. سجّل الدخول للمتابعة.",
  ai_unavailable: "تعذّر الرد الآن. لم تُحسب رسالتك، أرسلها مرة أخرى.",
  conflict: "انتهت هذه المحادثة.",
  gone: "انتهت هذه الجلسة. أعد تحميل الصفحة لبدء محاولة جديدة.",
  failed: "تعذّر إرسال رسالتك. حاول مرة أخرى.",
};

function codeOf(status: number | undefined, code: unknown): LabAiErrorCode {
  if (code === "points_used_up" || code === "ai_sign_in_required" || code === "ai_unavailable") return code;
  if (status === 402) return "points_used_up";
  if (status === 409) return "conflict";
  if (status === 410) return "gone";
  if (status === 503 || status === 502 || status === 504) return "ai_unavailable";
  return "failed";
}

function numberOrUndefined(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function toError(status: number | undefined, detail: unknown): LabAiError {
  const body = (detail && typeof detail === "object" ? detail : {}) as Record<string, unknown>;
  const code = codeOf(status, body.code);
  return new LabAiError(code, MESSAGES[code], { status, needed: numberOrUndefined(body.needed), available: numberOrUndefined(body.available) });
}

/** A labs AI failure from any transport, as one typed error. */
export function toLabAiError(error: unknown): LabAiError {
  if (error instanceof LabAiError) return error;
  if (error instanceof ApiError) return toError(error.status, error.details.detail);
  return new LabAiError("failed", MESSAGES.failed);
}

export type LabAiTurnInput = { sessionId: string; persona: string; text: string; clientTurnId: string };

function post(input: LabAiTurnInput, signal?: AbortSignal): Promise<Response> {
  const anonymousId = getAnonymousLabId();
  return fetch("/api/labs/ai-turn", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream", ...(anonymousId ? { [ANONYMOUS_HEADER]: anonymousId } : {}) },
    body: JSON.stringify({ session_id: input.sessionId, persona: input.persona, text: input.text, client_turn_id: input.clientTurnId }),
    signal,
  });
}

/**
 * One message to a live character. The reply is handed on as it is written (`delta`, `reset`); the
 * promise resolves with the whole turn, or rejects with a `LabAiError`. The turn counts once per
 * `clientTurnId`, so a failed send is retried with the same id.
 */
export async function sendLabAiTurn(
  input: LabAiTurnInput,
  onEvent?: (event: Extract<LabAiTurnEvent, { type: "delta" | "reset" }>) => void,
  signal?: AbortSignal,
): Promise<LabAiTurn> {
  const transport = await getLabTransport();
  if (transport.mode !== "live") throw new LabAiError("ai_unavailable", "المحادثة الحية غير متاحة في الوضع التجريبي.");

  let response: Response;
  try {
    response = await post(input, signal);
    // The access token ran out: renew it and send the same turn again.
    if (response.status === 401 && (await refreshOnce())) response = await post(input, signal);
  } catch {
    throw new LabAiError("failed", MESSAGES.failed);
  }
  if (!response.ok || !response.body) {
    const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
    throw toError(response.status, body?.detail);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let final: LabAiTurn | null = null;
  let failure: LabAiError | null = null;
  const take = (data: string) => {
    let event: LabAiTurnEvent;
    try {
      event = JSON.parse(data) as LabAiTurnEvent;
    } catch {
      return; // a malformed frame is skipped; `final` carries the whole reply
    }
    if (event.type === "delta" || event.type === "reset") onEvent?.(event);
    else if (event.type === "final") final = event;
    else if (event.type === "error") failure = toError(event.status, event);
  };
  try {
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
        if (data) take(data);
        boundary = buffer.indexOf("\n\n");
      }
    }
  } catch {
    // The connection dropped mid-reply. The server finishes the turn anyway; sending again with
    // the same id returns it.
    throw new LabAiError("ai_unavailable", MESSAGES.ai_unavailable);
  }
  if (failure) throw failure;
  if (!final) throw new LabAiError("ai_unavailable", MESSAGES.ai_unavailable);
  return final;
}

/** The conversation with one character so far (after a reload, or when custom UI asks for it). */
export async function getLabAiHistory(sessionId: string, persona: string): Promise<LabAiHistory> {
  const transport = await getLabTransport();
  return transport.request<LabAiHistory>("GET", labPaths.aiTurns(sessionId, persona));
}
