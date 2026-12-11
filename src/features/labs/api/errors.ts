import { ApiError } from "@/lib/api/client";

import type { LabAccess } from "./contract";

/** Errors returned by the labs API (mock and live), shaped like FastAPI's `detail` payloads. */
export type LabApiErrorDetails = {
  status: number;
  code: string;
  detail?: unknown;
  requestId?: string;
  url?: string;
};

export class LabApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: unknown;
  readonly requestId?: string;
  readonly url?: string;

  constructor(message: string, details: LabApiErrorDetails) {
    super(message);
    this.name = "LabApiError";
    this.status = details.status;
    this.code = details.code;
    this.detail = details.detail;
    this.requestId = details.requestId;
    this.url = details.url;
  }
}

export function isLabApiError(error: unknown): error is LabApiError {
  return error instanceof LabApiError;
}

export const LAB_LOCKED_MESSAGE = "هذا المعمل ضمن الاشتراك. اشترك في خطة تفتحه لتبدأ.";

/** A session start refused because the lab needs a plan (403 `{detail: {code: "lab_locked", access}}`). */
export class LabLockedError extends LabApiError {
  readonly access: LabAccess;

  constructor(access: LabAccess, details: Omit<LabApiErrorDetails, "code"> = { status: 403 }) {
    super(LAB_LOCKED_MESSAGE, { ...details, code: "lab_locked" });
    this.name = "LabLockedError";
    this.access = access;
  }
}

export function isLabLockedError(error: unknown): error is LabLockedError {
  return error instanceof LabLockedError;
}

function lockedAccessFrom(detail: unknown): LabAccess | null {
  if (!detail || typeof detail !== "object") return null;
  const body = detail as { code?: unknown; access?: unknown };
  if (body.code !== "lab_locked") return null;
  const access = body.access as Partial<LabAccess> | undefined;
  return {
    state: "locked",
    reason: typeof access?.reason === "string" ? access.reason : null,
    unlock_plans: Array.isArray(access?.unlock_plans) ? access.unlock_plans : [],
  };
}

/** The `lab_locked` refusal from the live (`ApiError`) or mock (`LabApiError`) transport as a typed error, else null. */
export function toLabLockedError(error: unknown): LabLockedError | null {
  if (error instanceof LabLockedError) return error;
  if (error instanceof ApiError) {
    const access = lockedAccessFrom(error.details.detail);
    return access ? new LabLockedError(access, { status: error.status, detail: error.details.detail, requestId: error.details.requestId ?? undefined, url: error.details.url }) : null;
  }
  if (error instanceof LabApiError) {
    const access = lockedAccessFrom(error.detail);
    return access ? new LabLockedError(access, { status: error.status, detail: error.detail, requestId: error.requestId, url: error.url }) : null;
  }
  return null;
}

/** Human-readable message from a mock/live error, for the small inline error states. */
export function labErrorMessage(error: unknown, fallback = "تعذّر إكمال الطلب. حاول مرة أخرى."): string {
  if (toLabLockedError(error)) return LAB_LOCKED_MESSAGE;
  if (error instanceof ApiError && error.details.detail && typeof error.details.detail === "object" && "message" in error.details.detail) {
    const message = (error.details.detail as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }
  if (error instanceof LabApiError) {
    if (typeof error.detail === "string" && error.detail.trim()) return error.detail;
    if (error.detail && typeof error.detail === "object" && "message" in error.detail) {
      const message = (error.detail as { message?: unknown }).message;
      if (typeof message === "string" && message.trim()) return message;
    }
    return error.message || fallback;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
