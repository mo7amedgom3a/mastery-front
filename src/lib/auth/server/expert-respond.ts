import "server-only";

import type { NextResponse } from "next/server";

import { authError, backendFailure, isBackendStatus } from "@/lib/auth/server/respond";

/** The backend's password rules, in the visitor's language. */
const POLICY_MESSAGES: Array<[RegExp, string]> = [
  [/at least (\d+) characters/i, "استخدم $1 أحرف على الأقل."],
  [/too long/i, "كلمة المرور طويلة جدًا."],
  [/start or end with a space/i, "لا تبدأ كلمة المرور أو تنتهي بمسافة."],
  [/Mix letters/i, "اخلط الحروف مع أرقام أو رموز."],
  [/email name/i, "لا تضع اسم بريدك داخل كلمة المرور."],
  [/different from the current/i, "اختر كلمة مرور مختلفة عن الحالية."],
];

export function passwordPolicyMessage(detail: string): string {
  for (const [pattern, message] of POLICY_MESSAGES) {
    const match = detail.match(pattern);
    if (match) return message.replace("$1", match[1] ?? "");
  }
  return "كلمة المرور لا تستوفي الشروط.";
}

/** Maps a backend failure of an expert-auth call to the answer the page shows. */
export function expertAuthFailure(scope: string, error: unknown): NextResponse {
  if (isBackendStatus(error, 401)) return authError(401, "unauthenticated", "البريد أو كلمة المرور غير صحيحة.");
  if (isBackendStatus(error, 422)) return authError(422, "invalid_request", passwordPolicyMessage(error.message));
  if (isBackendStatus(error, 404)) return authError(404, "invalid_request", "لوحة الخبراء غير متاحة حاليًا.");
  return backendFailure(`expert ${scope}`, error);
}
