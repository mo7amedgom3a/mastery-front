import type { NextRequest } from "next/server";

import { getApiBaseUrl } from "@/config/env";
import { ACCESS_COOKIE, EXPERT_ACCESS_COOKIE } from "@/lib/auth/cookie-names";
import { backendHeaders } from "@/lib/auth/server/forward";
import { rejectCrossOrigin } from "@/lib/auth/server/guard";
import { authError } from "@/lib/auth/server/respond";

const MAX_MESSAGE_CHARS = 4000;
const MAX_HISTORY = 20;
/** Until the backend answers at all; once streaming, the stream runs as long as it needs. */
const CONNECT_TIMEOUT_MS = 20_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGES = new Set(["profile", "page", "blog", "blog_list", "products", "consultation_page"]);

type TurnBody = {
  message: string;
  conversation_id: string | null;
  history: { role: "user" | "assistant"; content: string }[];
  context: { page: string | null; post_id: string | null; draft_id: string | null; product_id: string | null };
};

function uuidOrNull(value: unknown): string | null | undefined {
  if (value == null || value === "") return null;
  return typeof value === "string" && UUID_PATTERN.test(value) ? value : undefined;
}

function parseBody(raw: unknown): TurnBody | null {
  if (!raw || typeof raw !== "object") return null;
  const { message, history, context, conversation_id: conversationRaw } = raw as Record<string, unknown>;
  const conversationId = uuidOrNull(conversationRaw);
  if (conversationId === undefined) return null;
  if (typeof message !== "string") return null;
  const text = message.trim();
  if (!text || text.length > MAX_MESSAGE_CHARS) return null;
  const items = Array.isArray(history) ? history.slice(-MAX_HISTORY) : [];
  const cleanHistory: TurnBody["history"] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") return null;
    const { role, content } = item as Record<string, unknown>;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return null;
    cleanHistory.push({ role, content: content.slice(0, 4000) });
  }
  const ctx = (context && typeof context === "object" ? context : {}) as Record<string, unknown>;
  const page = typeof ctx.page === "string" && PAGES.has(ctx.page) ? ctx.page : null;
  const postId = uuidOrNull(ctx.post_id);
  const draftId = uuidOrNull(ctx.draft_id);
  const productId = uuidOrNull(ctx.product_id);
  if (postId === undefined || draftId === undefined || productId === undefined) return null;
  return { message: text, conversation_id: conversationId, history: cleanHistory, context: { page, post_id: postId, draft_id: draftId, product_id: productId } };
}

/**
 * One turn of the expert writing assistant (server-sent events). The `/api/b2c` door buffers
 * responses, so this one pipes the backend's stream through as it arrives. The expert session rides
 * along as a bearer token (the customer one while experts move over).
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

  const token = request.cookies.get(EXPERT_ACCESS_COOKIE)?.value ?? request.cookies.get(ACCESS_COOKIE)?.value;
  if (!token) return authError(401, "unauthenticated", "سجّل الدخول أولاً.");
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
    upstream = await fetch(`${getApiBaseUrl()}/experts/me/agent/turns`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (error) {
    console.error("[expert-agent] backend stream failed", error);
    return authError(502, "unavailable", "تعذّر الوصول للمساعد حاليًا. حاول بعد قليل.");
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
