import type { NextRequest } from "next/server";

import { expertRefresh } from "@/lib/api/expert-auth";
import { EXPERT_REFRESH_COOKIE } from "@/lib/auth/cookie-names";
import { clearExpertCookies, setExpertCookies } from "@/lib/auth/server/expert-cookies";
import { backendOptions } from "@/lib/auth/server/forward";
import { rejectCrossOrigin } from "@/lib/auth/server/guard";
import { authError, authJson, backendFailure, isBackendStatus } from "@/lib/auth/server/respond";

function signedOut() {
  const response = authError(401, "unauthenticated", "انتهت الجلسة. سجّل الدخول من جديد.");
  clearExpertCookies(response);
  return response;
}

/** Rotates the expert refresh token (both cookies are replaced). */
export async function POST(request: NextRequest) {
  const denied = rejectCrossOrigin(request);
  if (denied) return denied;
  const refreshToken = request.cookies.get(EXPERT_REFRESH_COOKIE)?.value;
  if (!refreshToken) return signedOut();
  try {
    const result = await expertRefresh({ refresh_token: refreshToken }, backendOptions(request));
    const response = authJson({ expert: result.expert });
    setExpertCookies(response, result);
    return response;
  } catch (error) {
    if (isBackendStatus(error, 401) || isBackendStatus(error, 404)) return signedOut();
    return backendFailure("expert refresh", error);
  }
}
