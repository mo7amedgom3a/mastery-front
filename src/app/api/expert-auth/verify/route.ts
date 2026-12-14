import type { NextRequest } from "next/server";
import { z } from "zod";

import { expertVerifyCode } from "@/lib/api/expert-auth";
import { backendOptions } from "@/lib/auth/server/forward";
import { setExpertCookies } from "@/lib/auth/server/expert-cookies";
import { expertAuthFailure } from "@/lib/auth/server/expert-respond";
import { rejectCrossOrigin } from "@/lib/auth/server/guard";
import { authJson, readAuthBody } from "@/lib/auth/server/respond";

const schema = z.object({
  email: z.string().trim().min(3).max(320),
  code: z.string().trim().min(1).max(20),
});

/** Step two of the expert sign-in: the emailed code. The session lives in httpOnly cookies. */
export async function POST(request: NextRequest) {
  const denied = rejectCrossOrigin(request);
  if (denied) return denied;
  const body = await readAuthBody(request, schema);
  if ("error" in body) return body.error;
  try {
    const result = await expertVerifyCode(body.data, backendOptions(request));
    const response = authJson({ expert: result.expert });
    setExpertCookies(response, result);
    return response;
  } catch (error) {
    return expertAuthFailure("verify code", error);
  }
}
