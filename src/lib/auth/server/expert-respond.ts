import "server-only";

import type { NextResponse } from "next/server";

import { authError, backendFailure, isBackendStatus } from "@/lib/auth/server/respond";

/** Maps a backend failure of an expert-auth call to the answer the page shows. */
export function expertAuthFailure(scope: string, error: unknown): NextResponse {
  if (isBackendStatus(error, 401)) {
    return authError(401, "unauthenticated", "الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزًا جديدًا إن لزم.");
  }
  if (isBackendStatus(error, 422)) return authError(422, "invalid_request", "أدخل بريدًا إلكترونيًا ورمزًا صحيحين.");
  if (isBackendStatus(error, 404)) return authError(404, "invalid_request", "لوحة الخبراء غير متاحة حاليًا.");
  return backendFailure(`expert ${scope}`, error);
}
