import { ApiError, apiRequest } from "@/lib/api/client";
import type { ExpertMe } from "@/lib/api/expert-auth";
import { getClientFingerprint } from "@/lib/customer-tracking";

/** Browser client for this app's expert sign-in endpoints (`/api/expert-auth/*`). */
const paths = {
  requestCode: "/api/expert-auth/code",
  verifyCode: "/api/expert-auth/verify",
  refresh: "/api/expert-auth/refresh",
  logout: "/api/expert-auth/logout",
  session: "/api/expert-auth/session",
} as const;

const REFRESH_LOCK = "mastery-expert-auth-refresh";

export type ExpertSession =
  | { expert: ExpertMe }
  | { expert: null; refreshable: boolean; notExpert?: boolean; disabled?: boolean };

function request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(method, path, { sameOrigin: true, body, context: { clientFingerprint: getClientFingerprint() } });
}

/** Emails a sign-in code (if the email has an expert account; the answer never says). */
export function requestExpertCode(email: string): Promise<{ sent: boolean; resendAfter: number }> {
  return request("POST", paths.requestCode, { email });
}

export async function verifyExpertCode(email: string, code: string): Promise<ExpertMe> {
  return (await request<{ expert: ExpertMe }>("POST", paths.verifyCode, { email, code })).expert;
}

export function expertSignOut(): Promise<unknown> {
  return request("POST", paths.logout);
}

export function getExpertSession(): Promise<ExpertSession> {
  return request("GET", paths.session);
}

async function refresh(): Promise<boolean> {
  const session = await getExpertSession();
  if (session.expert) return true;
  if (!session.refreshable) return false;
  try {
    await request("POST", paths.refresh);
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return false;
    throw error;
  }
}

let refreshing: Promise<boolean> | null = null;

/** Renews the expert session once for every caller (this tab and others); false when it is over. */
export function refreshExpertOnce(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      return await (typeof navigator !== "undefined" && navigator.locks
        ? navigator.locks.request(REFRESH_LOCK, refresh)
        : refresh());
    } catch {
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}
