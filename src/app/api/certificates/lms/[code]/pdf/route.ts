import { NextResponse, type NextRequest } from "next/server";

import { getApiBaseUrl } from "@/config/env";
import { routes } from "@/config/routes";
import { ACCESS_COOKIE } from "@/lib/auth/cookie-names";
import { backendHeaders } from "@/lib/auth/server/forward";
import { authError } from "@/lib/auth/server/respond";

const TIMEOUT_MS = 30_000;
const CODE_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * The signed-in customer's PDF of a certificate the LMS issued, rendered by the backend with the B2C template.
 * Like the B2C route: a storage link is passed on as a redirect, otherwise the PDF is streamed. A 409 means the
 * learner has no English name yet; the link was followed by the browser, so it lands on the certificates page
 * where the name form is.
 */
export async function GET(request: NextRequest, context: { params: Promise<{ code: string }> }) {
  const { code } = await context.params;
  if (!CODE_PATTERN.test(code)) return authError(404, "invalid_request", "الشهادة غير موجودة.");
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  if (!accessToken) return authError(401, "unauthenticated", "سجّل الدخول للمتابعة.");

  const download = request.nextUrl.searchParams.get("download") === "1";
  let upstream: Response;
  try {
    upstream = await fetch(
      `${getApiBaseUrl()}/me/certificates/lms/${encodeURIComponent(code)}/pdf${download ? "?download=true" : ""}`,
      {
        headers: backendHeaders(request, accessToken),
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
  } catch (error) {
    console.error("[certificates] lms pdf request failed", code, error);
    return authError(502, "unavailable", "تعذّر تحميل الشهادة حالياً. حاول مجدداً بعد قليل.");
  }

  const location = upstream.headers.get("Location");
  if (upstream.status >= 300 && upstream.status < 400 && location) {
    return NextResponse.redirect(location, { status: 307, headers: { "Cache-Control": "private, no-store" } });
  }
  if (upstream.status === 401) return authError(401, "unauthenticated", "سجّل الدخول للمتابعة.");
  if (upstream.status === 404) return authError(404, "invalid_request", "الشهادة غير موجودة.");
  if (upstream.status === 409) {
    return NextResponse.redirect(new URL(`${routes.studentCertificates}?needs_name=1`, request.url), {
      status: 303,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  if (!upstream.ok || !upstream.body) return authError(502, "unavailable", "الشهادة غير جاهزة للتحميل بعد.");
  return new NextResponse(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": upstream.headers.get("Content-Disposition") ?? "inline",
      "Cache-Control": "private, no-store",
    },
  });
}
