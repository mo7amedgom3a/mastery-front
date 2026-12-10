import type { NextRequest } from "next/server";

import { expertLogout } from "@/lib/api/expert-auth";
import { EXPERT_REFRESH_COOKIE } from "@/lib/auth/cookie-names";
import { clearExpertCookies } from "@/lib/auth/server/expert-cookies";
import { backendOptions } from "@/lib/auth/server/forward";
import { rejectCrossOrigin } from "@/lib/auth/server/guard";
import { authJson } from "@/lib/auth/server/respond";

/** Ends the expert session; the cookies go whether or not the backend answers. */
export async function POST(request: NextRequest) {
  const denied = rejectCrossOrigin(request);
  if (denied) return denied;
  const refreshToken = request.cookies.get(EXPERT_REFRESH_COOKIE)?.value ?? null;
  try {
    await expertLogout({ refresh_token: refreshToken }, backendOptions(request));
  } catch (error) {
    console.error("[expert-auth] logout failed", error);
  }
  const response = authJson({ signedOut: true });
  clearExpertCookies(response);
  return response;
}
