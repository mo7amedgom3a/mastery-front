/** Session cookies, set on this site's own origin by the `/api/auth/*` route handlers. */
export const ACCESS_COOKIE = "b2c_access_token";
export const REFRESH_COOKIE = "b2c_refresh_token";
/** Carries no secret: says a session may exist, for code that can't see the refresh cookie's path. */
export const SESSION_COOKIE = "b2c_session";
export const CHALLENGE_COOKIE = "b2c_login_challenge";
/** The only path the refresh token and the pending login are ever sent to. */
export const AUTH_API_PATH = "/api/auth";

/** The expert portal session (`/api/expert-auth/*`): separate tokens, never valid as a customer session. */
export const EXPERT_ACCESS_COOKIE = "b2c_expert_access_token";
export const EXPERT_REFRESH_COOKIE = "b2c_expert_refresh_token";
/** Carries no secret: says an expert session may exist (read by `middleware.ts`). */
export const EXPERT_SESSION_COOKIE = "b2c_expert_session";
/** The only path the expert refresh token is ever sent to. */
export const EXPERT_AUTH_API_PATH = "/api/expert-auth";
