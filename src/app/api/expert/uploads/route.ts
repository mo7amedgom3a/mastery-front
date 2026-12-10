import type { NextRequest } from "next/server";

import { getApiBaseUrl } from "@/config/env";
import { AVATAR_MAX_BYTES, AVATAR_TYPES } from "@/lib/api/avatar";
import { ACCESS_COOKIE, EXPERT_ACCESS_COOKIE } from "@/lib/auth/cookie-names";
import { backendHeaders } from "@/lib/auth/server/forward";
import { rejectCrossOrigin } from "@/lib/auth/server/guard";
import { authError, authJson } from "@/lib/auth/server/respond";

const TIMEOUT_MS = 30_000;

/**
 * Stores an image for the expert dashboard (avatar, cover, a blog or page image) and answers its
 * public URL. Nothing on the site uses it until an approved change points at it.
 * Body: multipart form with one `file` (PNG, JPEG or WebP, up to 5 MB).
 */
export async function POST(request: NextRequest) {
  const denied = rejectCrossOrigin(request);
  if (denied) return denied;
  const accessToken = request.cookies.get(EXPERT_ACCESS_COOKIE)?.value ?? request.cookies.get(ACCESS_COOKIE)?.value;
  if (!accessToken) return authError(401, "unauthenticated", "سجّل الدخول للمتابعة.");

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return authError(400, "invalid_request", "اختر صورة لرفعها.");
  if (!AVATAR_TYPES.has(file.type)) return authError(400, "invalid_request", "الصيغ المدعومة: PNG أو JPG أو WebP.");
  if (file.size > AVATAR_MAX_BYTES) return authError(400, "invalid_request", "حجم الصورة أكبر من 5 ميجابايت.");

  const headers = backendHeaders(request, accessToken);
  headers.set("Content-Type", file.type);
  try {
    const query = new URLSearchParams({ filename: (file.name || "image").slice(0, 300) });
    const upstream = await fetch(`${getApiBaseUrl()}/experts/me/uploads?${query}`, {
      method: "POST",
      headers,
      body: await file.arrayBuffer(),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (upstream.status === 401) return authError(401, "unauthenticated", "سجّل الدخول للمتابعة.");
    if (!upstream.ok) {
      console.error("[expert-upload] backend refused", upstream.status);
      return authError(upstream.status === 400 || upstream.status === 422 ? 400 : 502, "invalid_request", "تعذّر رفع الصورة. حاول مجددًا.");
    }
    return authJson((await upstream.json()) as { url: string });
  } catch (error) {
    console.error("[expert-upload] upload failed", error);
    return authError(502, "unavailable", "تعذّر رفع الصورة حالياً. حاول مجدداً بعد قليل.");
  }
}
