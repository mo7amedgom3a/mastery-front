import type { NextRequest } from "next/server";

import { getApiBaseUrl } from "@/config/env";
import { ACCESS_COOKIE, SESSION_COOKIE } from "@/lib/auth/cookie-names";
import { backendHeaders } from "@/lib/auth/server/forward";
import { rejectCrossOrigin } from "@/lib/auth/server/guard";
import { authError } from "@/lib/auth/server/respond";

/** The backend keeps the first 2,000 characters; anything far beyond that is not a message. */
const MAX_TEXT_CHARS = 8000;
/** Until the backend answers at all; once streaming, the stream runs as long as it needs. */
const CONNECT_TIMEOUT_MS = 20_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PERSONA_PATTERN = /^[A-Za-z0-9_-]{1,60}$/;
const TURN_ID_PATTERN = /^[A-Za-z0-9_-]{8,80}$/;

type TurnBody = { session_id: string; persona: string; text: string; client_turn_id: string | null };

function parseBody(raw: unknown): TurnBody | null {
  if (!raw || typeof raw !== "object") return null;
  const { session_id: sessionId, persona, text, client_turn_id: turnId } = raw as Record<string, unknown>;
  if (typeof sessionId !== "string" || !UUID_PATTERN.test(sessionId)) return null;
  if (typeof persona !== "string" || !PERSONA_PATTERN.test(persona)) return null;
  if (typeof text !== "string" || !text.trim() || text.length > MAX_TEXT_CHARS) return null;
  if (turnId != null && (typeof turnId !== "string" || !TURN_ID_PATTERN.test(turnId))) return null;
  return { session_id: sessionId, persona, text, client_turn_id: (turnId as string | null | undefined) ?? null };
}

/**
 * One message to a live character of a practice lab (server-sent events). The `/api/b2c` door
 * buffers responses, so this one pipes the backend's stream through as it arrives. A signed-in
 * learner's session rides along as a bearer token; a guest is known by the anonymous lab id.
 */
export async function POST(request: NextRequest) {
  const denied = rejectCrossOrigin(request);
  if (denied) return denied;

  let body: TurnBody | null;
  try {
    body = parseBody(await request.json());
  } catch {
    body = null;
  }
  if (!body) return authError(400, "invalid_request", "بيانات الطلب غير صحيحة.");

  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  // A session whose access token ran out: the page renews it and sends the turn again, so the
  // turn is never taken as a guest's by mistake.
  if (!token && request.cookies.has(SESSION_COOKIE)) return authError(401, "unauthenticated", "سجّل الدخول للمتابعة.");
  const headers = backendHeaders(request, token);
  headers.set("Content-Type", "application/json");
  headers.set("Accept", "text/event-stream");

  const connect = AbortSignal.timeout(CONNECT_TIMEOUT_MS);
  const controller = new AbortController();
  const abort = () => controller.abort();
  request.signal.addEventListener("abort", abort);
  connect.addEventListener("abort", abort);

  let upstream: Response;
  try {
    upstream = await fetch(`${getApiBaseUrl()}/me/labs/sessions/${body.session_id}/ai/${body.persona}/turns`, {
      method: "POST",
      headers,
      body: JSON.stringify({ text: body.text, client_turn_id: body.client_turn_id ?? undefined }),
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (error) {
    console.error("[labs-ai] backend stream failed", error);
    return authError(502, "unavailable", "تعذّر الوصول للمحادثة حاليًا. حاول بعد قليل.");
  } finally {
    connect.removeEventListener("abort", abort);
  }

  if (!upstream.ok || !upstream.body) {
    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Type": upstream.headers.get("Content-Type") ?? "application/json",
      },
    });
  }

  return new Response(upstream.body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "private, no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
