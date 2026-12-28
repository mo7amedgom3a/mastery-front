import { apiFetch } from "@/lib/api/client";
import type { SuccessResponse } from "@/lib/api/operation-types";
import { cachedRead } from "@/lib/api/server-cache";

export type InstallmentPolicy = SuccessResponse<"installments_policy_api_v1_installments_policy_get">;

/** The minimum price and retry days staff set in the admin. Null when the API is down: the terms page then leaves the numbers out. */
export async function loadInstallmentPolicy(): Promise<InstallmentPolicy | null> {
  try {
    return await apiFetch<InstallmentPolicy>("/installments/policy", cachedRead(300, ["installments-policy"]));
  } catch (error) {
    console.error("installments policy", error);
    return null;
  }
}
