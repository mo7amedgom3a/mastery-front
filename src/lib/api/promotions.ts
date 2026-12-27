import { apiRequest, type ApiRequestOptions } from "@/lib/api/client";
import { customerRequest, withAuthCookies, type AuthenticatedRequestOptions } from "@/lib/api/customers";
import type { SuccessResponse } from "@/lib/api/operation-types";

/** Coupons staff let apply by themselves (`/api/v1/promotions/auto-apply`). */

type AutoOperation = "auto_apply_coupons_api_v1_promotions_auto_apply_get";
type MineOperation = "my_auto_apply_coupons_api_v1_promotions_auto_apply_me_get";

export type AutoCoupon = SuccessResponse<AutoOperation>["coupons"][number];

export function listAutoCoupons(options?: ApiRequestOptions): Promise<SuccessResponse<AutoOperation>> {
  return apiRequest("GET", "/api/v1/promotions/auto-apply", { ...options });
}

/** Which of them the signed-in customer can still use (one use each, first purchase only). */
export function listMyAutoCoupons(options?: AuthenticatedRequestOptions): Promise<SuccessResponse<MineOperation>> {
  return customerRequest("GET", "/api/v1/promotions/auto-apply/me", withAuthCookies(options));
}
