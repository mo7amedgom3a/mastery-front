import type { NextRequest } from "next/server";
import { z } from "zod";

import { expertRequestCode } from "@/lib/api/expert-auth";
import { expertAuthFailure } from "@/lib/auth/server/expert-respond";
import { backendOptions } from "@/lib/auth/server/forward";
import { rejectCrossOrigin } from "@/lib/auth/server/guard";
import { authJson, readAuthBody } from "@/lib/auth/server/respond";

/** Seconds before the page offers to send another code (as on the customer sign-in). */
const RESEND_AFTER_SECONDS = 60;

const schema = z.object({ email: z.string().trim().min(3).max(320) });

/**
 * Step one of the expert sign-in: emails a code. The answer is the same whether or not the email
 * has an expert account, so this can't be used to find out who is an expert.
 */
export async function POST(request: NextRequest) {
  const denied = rejectCrossOrigin(request);
  if (denied) return denied;
  const body = await readAuthBody(request, schema);
  if ("error" in body) return body.error;
  try {
    await expertRequestCode(body.data, backendOptions(request));
    return authJson({ sent: true, resendAfter: RESEND_AFTER_SECONDS });
  } catch (error) {
    return expertAuthFailure("request code", error);
  }
}
