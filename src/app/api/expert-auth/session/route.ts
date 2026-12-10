import type { NextRequest } from "next/server";

import { expertMe } from "@/lib/api/expert-auth";
import { ACCESS_COOKIE, EXPERT_ACCESS_COOKIE, EXPERT_REFRESH_COOKIE } from "@/lib/auth/cookie-names";
import { backendOptions } from "@/lib/auth/server/forward";
import { authJson, backendFailure, isBackendStatus } from "@/lib/auth/server/respond";

/**
 * The signed-in expert, or `{ expert: null, refreshable }`. Falls back to the customer session so a
 * customer linked to a consultant (the older sign-in) still reaches the dashboard.
 */
export async function GET(request: NextRequest) {
  const expertToken = request.cookies.get(EXPERT_ACCESS_COOKIE)?.value;
  const token = expertToken ?? request.cookies.get(ACCESS_COOKIE)?.value;
  const refreshable = Boolean(request.cookies.get(EXPERT_REFRESH_COOKIE)?.value);
  if (!token) return authJson({ expert: null, refreshable });
  try {
    return authJson({ expert: await expertMe(backendOptions(request, token)) });
  } catch (error) {
    if (isBackendStatus(error, 401)) return authJson({ expert: null, refreshable: refreshable || !expertToken });
    if (isBackendStatus(error, 403)) return authJson({ expert: null, refreshable: false, notExpert: true });
    if (isBackendStatus(error, 404)) return authJson({ expert: null, refreshable: false, disabled: true });
    return backendFailure("expert session", error);
  }
}
