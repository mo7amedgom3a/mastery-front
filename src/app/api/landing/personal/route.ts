import { NextResponse, type NextRequest } from "next/server";

import { getPersonalLanding } from "@/features/landing/api/get-personal-landing";

/** Same shape the browser generates (see `lib/customer-tracking`). */
const FINGERPRINT_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

/**
 * The visitor's own order of the landing rows. The landing page is one cached page for everyone, so the
 * browser asks for this once it is loaded; `null` means "nothing known, keep the page's order".
 */
export async function GET(request: NextRequest) {
  const fingerprint = request.headers.get("x-client-fingerprint");
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const landing = await getPersonalLanding({
      fingerprint: fingerprint && FINGERPRINT_PATTERN.test(fingerprint) ? fingerprint : null,
      accessToken: request.cookies.get("b2c_access_token")?.value ?? null,
    });
    return NextResponse.json(landing, { headers });
  } catch (error) {
    console.error("[api] personal landing order failed", error);
    return NextResponse.json(null, { headers });
  }
}
