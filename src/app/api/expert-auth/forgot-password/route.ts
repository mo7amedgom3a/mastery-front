import type { NextRequest } from "next/server";
import { z } from "zod";

import { expertForgotPassword } from "@/lib/api/expert-auth";
import { expertAuthFailure } from "@/lib/auth/server/expert-respond";
import { backendOptions } from "@/lib/auth/server/forward";
import { rejectCrossOrigin } from "@/lib/auth/server/guard";
import { authJson, readAuthBody } from "@/lib/auth/server/respond";

const schema = z.object({ email: z.string().trim().min(3).max(320) });

/** Always "accepted": whether the email has an expert account is never revealed. */
export async function POST(request: NextRequest) {
  const denied = rejectCrossOrigin(request);
  if (denied) return denied;
  const body = await readAuthBody(request, schema);
  if ("error" in body) return body.error;
  try {
    await expertForgotPassword(body.data, backendOptions(request));
    return authJson({ accepted: true });
  } catch (error) {
    return expertAuthFailure("forgot password", error);
  }
}
