import type { NextRequest } from "next/server";

import { getApiBaseUrl } from "@/config/env";
import { ACCESS_COOKIE } from "@/lib/auth/cookie-names";
import { backendHeaders } from "@/lib/auth/server/forward";
import { rejectCrossOrigin } from "@/lib/auth/server/guard";
import { authError } from "@/lib/auth/server/respond";

/** The backend's own limit on a message. */
const MAX_MESSAGE_CHARS = 1500;
/** Until the backend answers at all; once streaming, the stream runs as long as it needs. */
const CONNECT_TIMEOUT_MS = 20_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type StreamBody = {
  message: string;
  session_id: string | null;
  mode: "build" | "replan" | "edit";
  locale: "ar" | "en";
  /** The path an "edit" turn changes. */
  path_id?: string;
  /** "build_now": skip the remaining needs-analysis questions. */
  action?: "build_now";
};

function parseBody(raw: unknown): StreamBody | null {
  if (!raw || typeof raw !== "object") return null;
  const { message, session_id: sessionId, mode, locale, action, path_id: pathId } = raw as Record<string, unknown>;
  if (typeof message !== "string") return null;
  const text = message.trim();
  if (!text || text.length > MAX_MESSAGE_CHARS) return null;
  if (sessionId != null && (typeof sessionId !== "string" || !UUID_PATTERN.test(sessionId))) return null;
  if (mode === "edit" && (typeof pathId !== "string" || !UUID_PATTERN.test(pathId))) return null;
  return {
    message: text,
    session_id: sessionId ?? null,
    mode: mode === "replan" ? "replan" : mode === "edit" ? "edit" : "build",
    ...(mode === "edit" ? { path_id: pathId as string } : {}),
    locale: locale === "en" ? "en" : "ar",
    ...(action === "build_now" ? { action: "build_now" as const } : {}),
  };
}

/**
 * The learning-path planner's turn stream (server-sent events), for `/students/learning-path`. The
 * `/api/b2c` door buffers responses, so this one pipes the backend's stream through as it arrives.
 * Signed-in students only: the session rides along as a bearer token.
 */
export async function POST(request: NextRequest) {
  const denied = rejectCrossOrigin(request);
  if (denied) return denied;

  let body: StreamBody | null;
  try {
    body = parseBody(await request.json());
  } catch {
    body = null;
  }
  if (!body) return authError(400, "invalid_request", "بيانات الطلب غير صحيحة.");

  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  if (!token) return authError(401, "unauthenticated", "سجّل الدخول أولاً.");
  const headers = backendHeaders(request, token);
  headers.set("Content-Type", "application/json");
  headers.set("Accept", "text/event-stream");
  const requestId = request.headers.get("x-request-id");
  if (requestId && UUID_PATTERN.test(requestId)) headers.set("X-Request-ID", requestId);

  // The student leaving the page (or leaving) aborts the backend call too.
  const connect = AbortSignal.timeout(CONNECT_TIMEOUT_MS);
  const controller = new AbortController();
  const abort = () => controller.abort();
  request.signal.addEventListener("abort", abort);
  connect.addEventListener("abort", abort);

  let upstream: Response;
  try {
    upstream = await fetch(`${getApiBaseUrl()}/me/learning-paths/agent/stream`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (error) {
    console.error("[learning-path] backend stream failed", error);
    return authError(502, "unavailable", "تعذّر الوصول لمخطِّط المسار حاليًا. حاول بعد قليل.");
  } finally {
    connect.removeEventListener("abort", abort);
  }

  if (!upstream.ok || !upstream.body) {
    const responseHeaders = new Headers({ "Cache-Control": "private, no-store" });
    const retryAfter = upstream.headers.get("Retry-After");
    if (retryAfter) responseHeaders.set("Retry-After", retryAfter);
    responseHeaders.set("Content-Type", upstream.headers.get("Content-Type") ?? "application/json");
    return new Response(await upstream.text(), { status: upstream.status, headers: responseHeaders });
  }

  return new Response(upstream.body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "private, no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
