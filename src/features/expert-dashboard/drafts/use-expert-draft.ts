"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

import { ApiError } from "@/lib/api/client";
import {
  cancelExpertDraft,
  expertChangeKeys,
  expertChangeQueries,
  saveExpertDraft,
  submitExpertDraft,
  updateExpertDraft,
  type ChangeTargetType,
  type ExpertChangeRequest,
} from "@/lib/api/expert-changes";
import { expertWorkspaceKeys } from "@/lib/api/expert-workspace";

import { expertSessionKey } from "../model/session";

type Payload = Record<string, unknown>;

export type DraftTarget = {
  targetType: ChangeTargetType;
  /** The live record (a post id); omit for the expert's own profile/page and for a new post. */
  targetId?: string;
  /** A known request (a new post's draft has no target id yet). */
  changeId?: string;
};

/** Arabic message for a failed draft call; keeps the backend's validation detail for the expert. */
export function draftErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) return "تغيّرت هذه المسودة أو المحتوى الأصلي من مكان آخر. حدّث الصفحة ثم أعد المحاولة.";
    if (error.status === 400 || error.status === 422) return `تحقق من البيانات: ${error.message}`;
    if (error.status === 403) return "لا تملك صلاحية هذا الإجراء.";
  }
  return "تعذّر الحفظ حاليًا. حاول مجددًا بعد قليل.";
}

/**
 * One editable target as a draft: what is live, the open draft (if any), and save / submit /
 * withdraw. Nothing here changes the site; an admin approves a submitted draft.
 */
export function useExpertDraft({ targetType, targetId, changeId }: DraftTarget) {
  const queryClient = useQueryClient();
  const byId = useQuery({ ...expertChangeQueries.one(changeId ?? ""), enabled: Boolean(changeId) });
  // A post not written yet has nothing live to load.
  const brandNew = !changeId && !targetId && targetType === "blog_post";
  const live = useQuery({ ...expertChangeQueries.live(targetType, targetId), enabled: !changeId && !brandNew });
  const history = useQuery(expertChangeQueries.list());

  const active: ExpertChangeRequest | null = changeId
    ? byId.data && (byId.data.status === "draft" || byId.data.status === "submitted") ? byId.data : null
    : (live.data?.active ?? null);
  const liveValue: Payload | null = changeId ? (byId.data?.base ?? null) : (live.data?.live ?? null);
  const closed = changeId && byId.data && !active ? byId.data : null;

  /** The newest decision on this target since the open draft started (a rejection note to read). */
  const lastDecision = useMemo(() => {
    const items = history.data ?? [];
    const sameTarget = items.filter(
      (item) =>
        item.target_type === targetType &&
        // Profile and page are one per expert; a post is matched by its id, a new post by its request.
        (changeId ? item.change_request_id === changeId : targetId ? item.target_id === targetId : true) &&
        (item.status === "rejected" || item.status === "stale" || item.status === "approved"),
    );
    const latest = sameTarget.sort((a, b) => (b.decided_at ?? b.updated_at).localeCompare(a.decided_at ?? a.updated_at))[0];
    if (!latest) return null;
    if (active && (latest.decided_at ?? latest.updated_at) < active.created_at) return null;
    return latest;
  }, [history.data, targetType, targetId, changeId, active]);

  const store = (request: ExpertChangeRequest) => {
    queryClient.setQueryData(expertChangeKeys.one(request.change_request_id), request);
    void queryClient.invalidateQueries({ queryKey: expertChangeKeys.all });
    void queryClient.invalidateQueries({ queryKey: expertSessionKey });
    void queryClient.invalidateQueries({ queryKey: expertWorkspaceKeys.posts() });
  };

  const save = useMutation({
    mutationFn: ({ payload, summary }: { payload: Payload; summary?: string }) =>
      active
        ? updateExpertDraft(active.change_request_id, { payload, revision: active.revision, summary })
        : saveExpertDraft({ target_type: targetType, target_id: targetId ?? null, payload, summary }),
    onSuccess: store,
  });
  const submit = useMutation({
    mutationFn: async ({ payload, summary, dirty }: { payload: Payload; summary?: string; dirty: boolean }) => {
      let request = active;
      if (!request || dirty) request = await save.mutateAsync({ payload, summary });
      return submitExpertDraft(request.change_request_id, summary);
    },
    onSuccess: store,
  });
  const cancel = useMutation({
    mutationFn: () => cancelExpertDraft(active!.change_request_id),
    onSuccess: store,
  });

  return {
    loading: changeId ? byId.isPending : brandNew ? false : live.isPending,
    error: changeId ? byId.error : brandNew ? null : live.error,
    live: liveValue,
    active,
    closed,
    lastDecision,
    save,
    submit,
    cancel,
  };
}
