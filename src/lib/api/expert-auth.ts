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
  must_change_password: boolean;
  /** `expert`: signed in with the expert password; `customer`: the older customer sign-in. */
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
  login: "/api/v1/expert-auth/login",
  refresh: "/api/v1/expert-auth/refresh",
  logout: "/api/v1/expert-auth/logout",
  me: "/api/v1/expert-auth/me",
  changePassword: "/api/v1/expert-auth/change-password",
  forgotPassword: "/api/v1/expert-auth/forgot-password",
  resetPassword: "/api/v1/expert-auth/reset-password",
} as const;

export function expertLogin(body: { email: string; password: string }, options?: Options) {
  return apiRequest<ExpertTokenResponse>("POST", paths.login, { ...options, body });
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

export function expertChangePassword(body: { current_password: string; new_password: string }, options?: Options) {
  return apiRequest<void>("POST", paths.changePassword, { ...options, body });
}

export function expertForgotPassword(body: { email: string }, options?: Options) {
  return apiRequest<{ accepted: boolean }>("POST", paths.forgotPassword, { ...options, body });
}

export function expertResetPassword(body: { token: string; new_password: string }, options?: Options) {
  return apiRequest<void>("POST", paths.resetPassword, { ...options, body });
}
