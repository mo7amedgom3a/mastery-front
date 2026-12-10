import type { NextRequest } from "next/server";
import { z } from "zod";

import { expertChangePassword } from "@/lib/api/expert-auth";
import { EXPERT_ACCESS_COOKIE } from "@/lib/auth/cookie-names";
import { expertAuthFailure } from "@/lib/auth/server/expert-respond";
import { backendOptions } from "@/lib/auth/server/forward";
import { rejectCrossOrigin } from "@/lib/auth/server/guard";
import { authError, authJson, isBackendStatus, readAuthBody } from "@/lib/auth/server/respond";

const schema = z.object({ current_password: z.string().min(1).max(200), new_password: z.string().min(1).max(200) });

export async function POST(request: NextRequest) {
  const denied = rejectCrossOrigin(request);
  if (denied) return denied;
  const token = request.cookies.get(EXPERT_ACCESS_COOKIE)?.value;
  if (!token) return authError(401, "unauthenticated", "سجّل الدخول للمتابعة.");
  const body = await readAuthBody(request, schema);
  if ("error" in body) return body.error;
  try {
    await expertChangePassword(body.data, backendOptions(request, token));
    return authJson({ changed: true });
  } catch (error) {
    if (isBackendStatus(error, 401) && /current password/i.test(error.message)) {
      return authError(422, "invalid_request", "كلمة المرور الحالية غير صحيحة.");
    }
    return expertAuthFailure("change password", error);
  }
}
