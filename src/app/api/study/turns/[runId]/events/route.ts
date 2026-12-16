import type { NextRequest } from "next/server";

import { getApiBaseUrl } from "@/config/env";
import { ACCESS_COOKIE } from "@/lib/auth/cookie-names";
import { backendHeaders } from "@/lib/auth/server/forward";
import { rejectCrossOrigin } from "@/lib/auth/server/guard";
import { authError } from "@/lib/auth/server/respond";

/** Until the backend answers at all; once streaming, the stream runs as long as it needs. */
const CONNECT_TIMEOUT_MS = 20_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVENT_ID_PATTERN = /^[0-9A-Za-z_-]{1,30}$/;

/**
 * Follows one answer of «ماستري الذكي» (server-sent events). The `/api/b2c` door buffers responses, so this
 * one pipes the backend's stream through as it arrives. The answer itself runs on the server: closing this
 * stream does not stop it, and `?after=<event id>` continues where the page left off.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ runId: string }> }) {
  const denied = rejectCrossOrigin(request);
  if (denied) return denied;

  const { runId } = await params;
  const after = request.nextUrl.searchParams.get("after");
  if (!UUID_PATTERN.test(runId) || (after !== null && !EVENT_ID_PATTERN.test(after))) {
    return authError(400, "invalid_request", "بيانات الطلب غير صحيحة.");
  }
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  if (!token) return authError(401, "unauthenticated", "سجّل الدخول أولاً.");
  const headers = backendHeaders(request, token);
  headers.set("Accept", "text/event-stream");
  const requestId = request.headers.get("x-request-id");
  if (requestId && UUID_PATTERN.test(requestId)) headers.set("X-Request-ID", requestId);

  const connect = AbortSignal.timeout(CONNECT_TIMEOUT_MS);
  const controller = new AbortController();
  const abort = () => controller.abort();
  request.signal.addEventListener("abort", abort);
  connect.addEventListener("abort", abort);

  let upstream: Response;
  try {
    upstream = await fetch(`${getApiBaseUrl()}/me/study/turns/${runId}/events${after ? `?after=${encodeURIComponent(after)}` : ""}`, {
      headers,
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (error) {
    if (!request.signal.aborted) console.error("[study] backend stream failed", error);
    return authError(502, "unavailable", "تعذّر الوصول إلى ماستري الذكي حاليًا. حاول بعد قليل.");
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
