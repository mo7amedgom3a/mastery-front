import { apiRequest, type ApiRequestOptions } from "@/lib/api/client";

/** Backend `/api/v1/expert-auth/*`: called by this app's `/api/expert-auth/*` route handlers only. */
export type ExpertMe = {
  instructor_id: string;
  expert_key: string;
  consultant_id: string | null;
  has_consultations: boolean;
  expert_account_id: string | null;
  email: string | null;
  display_name: string;
  avatar_url: string | null;
  headline: string | null;
  /** Always false: experts sign in with an emailed code, there is no password to change. */
  must_change_password: boolean;
  /** `expert`: signed in with the expert email code; `customer`: the older customer sign-in. */
  via: "expert" | "customer";
  pending_changes: number;
};

export type ExpertTokenResponse = {
  access_token: string;
  access_expires_at: string;
  expires_in: number;
  refresh_token: string;
  refresh_expires_at: string;
  token_type: string;
  expert: ExpertMe;
};

type Options = Omit<ApiRequestOptions, "body">;

const paths = {
  requestCode: "/api/v1/expert-auth/login/code",
  verifyCode: "/api/v1/expert-auth/login/verify",
  refresh: "/api/v1/expert-auth/refresh",
  logout: "/api/v1/expert-auth/logout",
  me: "/api/v1/expert-auth/me",
} as const;

/** Always accepted: whether the email has an expert account is never revealed. */
export function expertRequestCode(body: { email: string }, options?: Options) {
  return apiRequest<{ accepted: boolean; expires_in: number }>("POST", paths.requestCode, { ...options, body });
}

export function expertVerifyCode(body: { email: string; code: string }, options?: Options) {
  return apiRequest<ExpertTokenResponse>("POST", paths.verifyCode, { ...options, body });
}

export function expertRefresh(body: { refresh_token: string }, options?: Options) {
  return apiRequest<ExpertTokenResponse>("POST", paths.refresh, { ...options, body });
}

export function expertLogout(body: { refresh_token: string | null }, options?: Options) {
  return apiRequest<void>("POST", paths.logout, { ...options, body });
}

export function expertMe(options?: Options) {
  return apiRequest<ExpertMe>("GET", paths.me, options);
}
