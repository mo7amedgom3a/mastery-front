import { ApiError, apiRequest } from "@/lib/api/client";
import type { ExpertMe } from "@/lib/api/expert-auth";
import { getClientFingerprint } from "@/lib/customer-tracking";

/** Browser client for this app's expert sign-in endpoints (`/api/expert-auth/*`). */
const paths = {
  login: "/api/expert-auth/login",
  refresh: "/api/expert-auth/refresh",
  logout: "/api/expert-auth/logout",
  session: "/api/expert-auth/session",
  changePassword: "/api/expert-auth/change-password",
  forgotPassword: "/api/expert-auth/forgot-password",
  resetPassword: "/api/expert-auth/reset-password",
} as const;

const REFRESH_LOCK = "mastery-expert-auth-refresh";

export type ExpertSession =
  | { expert: ExpertMe }
  | { expert: null; refreshable: boolean; notExpert?: boolean; disabled?: boolean };

function request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(method, path, { sameOrigin: true, body, context: { clientFingerprint: getClientFingerprint() } });
}

export async function expertSignIn(email: string, password: string): Promise<ExpertMe> {
  return (await request<{ expert: ExpertMe }>("POST", paths.login, { email, password })).expert;
}

export function expertSignOut(): Promise<unknown> {
  return request("POST", paths.logout);
}

export function getExpertSession(): Promise<ExpertSession> {
  return request("GET", paths.session);
}

export function changeExpertPassword(currentPassword: string, newPassword: string): Promise<unknown> {
  return request("POST", paths.changePassword, { current_password: currentPassword, new_password: newPassword });
}

export function requestExpertPasswordReset(email: string): Promise<unknown> {
  return request("POST", paths.forgotPassword, { email });
}

export function resetExpertPassword(token: string, newPassword: string): Promise<unknown> {
  return request("POST", paths.resetPassword, { token, new_password: newPassword });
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
