"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { textDir } from "@/components/content/bidi";
import { ApiError } from "@/lib/api/client";
import {
  cancelStudyArtifact,
  createStudyArtifact,
  deleteStudyArtifact,
  isMaking,
  limitsFromError,
  regenerateStudyArtifact,
  studyErrorCode,
  studyKeys,
  studyQueries,
  type StudyArtifact,
  type StudyArtifactKind,
  type StudyArtifactRequest,
  type StudyArtifactStarted,
  type StudyDifficulty,
  type StudyHome,
} from "@/lib/api/study";
import { createRequestId } from "@/lib/customer-tracking";
import { trackAi } from "@/lib/observability/behavior";

import { artifactErrorText, isWritten } from "./copy";
import type { StudyScope } from "./scope";

export type StudyItemRequest = { kind: StudyArtifactKind; topic: string; scope: StudyScope; count?: number; difficulty?: StudyDifficulty };

function createErrorText(error: unknown): string {
  switch (studyErrorCode(error)) {
    case "limit_reached":
      return "استخدمت حد اليوم كله.";
    case "points_used_up":
      return "لا تكفي نقاطك لهذا الطلب الآن.";
    case "items_running":
      return "يُجهَّز لك عنصران الآن. انتظر حتى يكتمل أحدهما.";
    case "choose_source":
      return artifactErrorText({ status: "failed", error_code: "choose_source" });
    case "course_not_found":
      return "هذه الدورة لم تعد متاحة في حسابك.";
    case "disabled":
      return "ماستري الذكي غير متاح حاليًا.";
  }
  if (error instanceof ApiError && error.status === 429) return "أرسلت طلبات كثيرة خلال وقت قصير. انتظر قليلًا ثم حاول مجددًا.";
  return "تعذّر البدء. تحقق من اتصالك ثم حاول مجددًا.";
}

/** A lost reply is repeated once: the same request id can't start a second item. */
function startOnce(start: () => Promise<StudyArtifactStarted>): Promise<StudyArtifactStarted> {
  return start().catch((cause: unknown) => {
    if (cause instanceof ApiError && cause.status < 500) throw cause;
    return start();
  });
}

/** The student's maps, quizzes, exams and cards. They are made on the server, so leaving the page loses nothing. */
export function useStudyItems() {
  const queryClient = useQueryClient();
  const list = useQuery(studyQueries.artifacts());
  const items = list.data ?? [];
  const making = useRef<ReadonlySet<string>>(new Set());
  const [announcement, setAnnouncement] = useState("");
  /** Made during this visit and not opened yet, newest first: shown as new until opened. */
  const [fresh, setFresh] = useState<string[]>([]);

  useEffect(() => {
    if (!list.data) return;
    const ended = list.data.filter((item) => making.current.has(item.artifact_id) && !isMaking(item));
    making.current = new Set(list.data.filter(isMaking).map((item) => item.artifact_id));
    if (ended.length === 0) return;
    setAnnouncement(ended.map((item) => (item.status === "done" ? `جاهز: ${item.title}` : artifactErrorText(item))).join(" "));
    const done = ended.filter((item) => item.status === "done").map((item) => item.artifact_id);
    if (done.length > 0) setFresh((current) => [...done, ...current.filter((id) => !done.includes(id))]);
    for (const item of ended) void queryClient.invalidateQueries({ queryKey: studyKeys.artifact(item.artifact_id) });
    // Every version carries the list of the others.
    if (ended.some((item) => isWritten(item.kind))) void queryClient.invalidateQueries({ queryKey: studyKeys.artifactDetails() });
    // A failed item is given back to the day's count.
    void queryClient.invalidateQueries({ queryKey: studyKeys.home() });
    void queryClient.invalidateQueries({ queryKey: studyKeys.points() });
    if (ended.some((item) => item.kind === "flashcards")) void queryClient.invalidateQueries({ queryKey: studyKeys.dueCards() });
  }, [list.data, queryClient]);

  const setItems = (change: (items: StudyArtifact[]) => StudyArtifact[]) =>
    queryClient.setQueryData<StudyArtifact[]>(studyKeys.artifacts(), (current) => change(current ?? []));

  /** The second click of a double click comes before the button is disabled: it gets the start of the first. */
  const starting = useRef<Promise<StudyArtifactStarted> | null>(null);
  const once = (start: () => Promise<StudyArtifactStarted>) =>
    (starting.current ??= start().finally(() => {
      starting.current = null;
    }));

  const started = ({ artifact, limits }: StudyArtifactStarted) => {
    trackAi("ai_item_created", "study", { item_type: artifact.kind });
    setItems((current) => [artifact, ...current.filter((item) => item.artifact_id !== artifact.artifact_id)]);
    queryClient.setQueryData<StudyHome>(studyKeys.home(), (home) => (home ? { ...home, limits } : home));
  };
  const refused = (error: unknown) => {
    const limits = limitsFromError(error);
    if (studyErrorCode(error) === "points_used_up") {
      trackAi("ai_points_used_up", "study");
      void queryClient.invalidateQueries({ queryKey: studyKeys.points() });
    }
    if (limits) queryClient.setQueryData<StudyHome>(studyKeys.home(), (home) => (home ? { ...home, limits } : home));
  };

  const create = useMutation({
    mutationFn: async ({ kind, topic, scope, count, difficulty }: StudyItemRequest) => {
      const body: StudyArtifactRequest = {
        kind,
        topic: topic || null,
        scope,
        locale: topic && textDir(topic) === "ltr" ? "en" : "ar",
        // Left out unless chosen, so a map can still be made by a backend older than this page.
        ...(count ? { count } : {}),
        ...(difficulty ? { difficulty } : {}),
        client_request_id: createRequestId(),
      };
      return startOnce(() => createStudyArtifact(body));
    },
    onSuccess: started,
    onError: refused,
  });
  const regenerate = useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) => {
      const body = { note: note || null, client_request_id: createRequestId() };
      return startOnce(() => regenerateStudyArtifact(id, body));
    },
    onSuccess: started,
    onError: refused,
  });

  return {
    items,
    /** Finished during this visit and not opened yet. */
    fresh: fresh.flatMap((id) => items.find((item) => item.artifact_id === id && item.status === "done") ?? []),
    isFresh: (id: string) => fresh.includes(id),
    /** Opened: no longer new. */
    seen: (id: string) => setFresh((current) => (current.includes(id) ? current.filter((other) => other !== id) : current)),
    loading: list.isPending,
    failed: list.isError && !list.data,
    announcement,
    create: (request: StudyItemRequest) => once(() => create.mutateAsync(request)),
    creating: create.isPending ? create.variables.kind : null,
    createError: create.isError ? createErrorText(create.error) : null,
    clearError: create.reset,
    /** Starts the next version and gives its id. */
    regenerate: async (id: string, note: string) => (await once(() => regenerate.mutateAsync({ id, note }))).artifact.artifact_id,
    regenerating: regenerate.isPending,
    regenerateError: regenerate.isError ? createErrorText(regenerate.error) : null,
    clearRegenerateError: regenerate.reset,
    stop: async (id: string) => {
      await cancelStudyArtifact(id);
      await queryClient.invalidateQueries({ queryKey: studyKeys.artifacts() });
    },
    remove: async (id: string) => {
      await deleteStudyArtifact(id);
      setItems((current) => current.filter((item) => item.artifact_id !== id));
      queryClient.removeQueries({ queryKey: studyKeys.artifact(id) });
      void queryClient.invalidateQueries({ queryKey: studyKeys.dueCards() });
      void queryClient.invalidateQueries({ queryKey: studyKeys.weakTopics() });
    },
  };
}
