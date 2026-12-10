import { queryOptions } from "@tanstack/react-query";

import { customerRequest, withAuthCookies } from "@/lib/api/customers";

/** What an expert can propose; every one is a draft a Mastery admin approves. */
export type ChangeTargetType = "profile" | "page_document" | "blog_post" | "consultation_service" | "coupon" | "product_page";
export type ChangeStatus = "draft" | "submitted" | "approved" | "rejected" | "cancelled" | "stale" | "superseded";

export type ExpertChangeRequest = {
  change_request_id: string;
  target_type: ChangeTargetType;
  target_id: string | null;
  title: string;
  status: ChangeStatus;
  revision: number;
  payload: Record<string, unknown>;
  base: Record<string, unknown> | null;
  summary: string | null;
  actor_type: "expert" | "ai";
  submitted_at: string | null;
  decided_at: string | null;
  decision_note: string | null;
  applied_target_id: string | null;
  created_at: string;
  updated_at: string;
};

export type LiveTarget = {
  target_type: ChangeTargetType;
  target_id: string | null;
  live: Record<string, unknown> | null;
  active: ExpertChangeRequest | null;
};

const paths = {
  list: "/api/v1/experts/me/changes",
  one: "/api/v1/experts/me/changes/{change_request_id}",
  live: "/api/v1/experts/me/changes/live/{target_type}",
  submit: "/api/v1/experts/me/changes/{change_request_id}/submit",
  cancel: "/api/v1/experts/me/changes/{change_request_id}/cancel",
} as const;

export function listExpertChanges(query?: { status?: ChangeStatus; target_type?: ChangeTargetType }) {
  return customerRequest<ExpertChangeRequest[]>("GET", paths.list, { ...withAuthCookies(), query });
}

export function getExpertChange(id: string) {
  return customerRequest<ExpertChangeRequest>("GET", paths.one, { ...withAuthCookies(), path: { change_request_id: id } });
}

export function getLiveTarget(targetType: ChangeTargetType, targetId?: string) {
  return customerRequest<LiveTarget>("GET", paths.live, {
    ...withAuthCookies(), path: { target_type: targetType }, query: targetId ? { target_id: targetId } : undefined,
  });
}

export function saveExpertDraft(body: {
  target_type: ChangeTargetType; target_id?: string | null; payload: Record<string, unknown>; summary?: string;
}) {
  return customerRequest<ExpertChangeRequest>("POST", paths.list, { ...withAuthCookies(), body });
}

export function updateExpertDraft(id: string, body: { payload: Record<string, unknown>; revision: number; summary?: string }) {
  return customerRequest<ExpertChangeRequest>("PUT", paths.one, { ...withAuthCookies(), path: { change_request_id: id }, body });
}

export function submitExpertDraft(id: string, summary?: string) {
  return customerRequest<ExpertChangeRequest>("POST", paths.submit, {
    ...withAuthCookies(), path: { change_request_id: id }, body: summary ? { summary } : {},
  });
}

export function cancelExpertDraft(id: string) {
  return customerRequest<ExpertChangeRequest>("POST", paths.cancel, { ...withAuthCookies(), path: { change_request_id: id } });
}

export const expertChangeKeys = {
  all: ["expert-portal", "changes"] as const,
  list: (filter?: { status?: ChangeStatus }) => [...expertChangeKeys.all, "list", filter ?? {}] as const,
  live: (targetType: ChangeTargetType, targetId?: string) => [...expertChangeKeys.all, "live", targetType, targetId ?? null] as const,
  one: (id: string) => [...expertChangeKeys.all, "one", id] as const,
};

export const expertChangeQueries = {
  list: (filter?: { status?: ChangeStatus }) =>
    queryOptions({ queryKey: expertChangeKeys.list(filter), queryFn: () => listExpertChanges(filter) }),
  live: (targetType: ChangeTargetType, targetId?: string) =>
    queryOptions({ queryKey: expertChangeKeys.live(targetType, targetId), queryFn: () => getLiveTarget(targetType, targetId) }),
  one: (id: string) => queryOptions({ queryKey: expertChangeKeys.one(id), queryFn: () => getExpertChange(id) }),
};
