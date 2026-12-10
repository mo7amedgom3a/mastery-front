import type { NextRequest } from "next/server";
import { z } from "zod";

import { expertResetPassword } from "@/lib/api/expert-auth";
import { expertAuthFailure } from "@/lib/auth/server/expert-respond";
import { backendOptions } from "@/lib/auth/server/forward";
import { rejectCrossOrigin } from "@/lib/auth/server/guard";
import { authError, authJson, isBackendStatus, readAuthBody } from "@/lib/auth/server/respond";

const schema = z.object({ token: z.string().min(10).max(200), new_password: z.string().min(1).max(200) });

export async function POST(request: NextRequest) {
  const denied = rejectCrossOrigin(request);
  if (denied) return denied;
  const body = await readAuthBody(request, schema);
  if ("error" in body) return body.error;
  try {
    await expertResetPassword(body.data, backendOptions(request));
    return authJson({ reset: true });
  } catch (error) {
    if (isBackendStatus(error, 401)) return authError(400, "invalid_request", "الرابط غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا.");
    return expertAuthFailure("reset password", error);
  }
}
