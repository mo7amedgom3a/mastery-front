"use client";

import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { answerStudyQuestion, studyErrorCode, studyKeys, studyQueries, submitStudyAttempt, type StudyAttempt } from "@/lib/api/study";

import { attemptErrorText } from "./copy";

const TYPING_PAUSE_MS = 1_200;
const without = <T,>(record: Record<string, T>, key: string) => Object.fromEntries(Object.entries(record).filter(([id]) => id !== key));

/**
 * One try at a quiz or an exam. What the student picks or types shows at once and is sent in order, one answer at a
 * time; `drafts` holds only what the server has not confirmed.
 */
export function useAttempt(attemptId: string, artifactId: string) {
  const queryClient = useQueryClient();
  const key = studyKeys.attempt(attemptId);
  const query = useQuery(studyQueries.attempt(attemptId));
  const attempt = query.data;
  const latest = useRef<Record<string, string>>({});
  const timers = useRef(new Map<string, number>());
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const changeDrafts = (next: Record<string, string>) => {
    latest.current = next;
    setDrafts(next);
  };
  const dropDraft = (questionId: string, value: string) => {
    if (latest.current[questionId]?.trim() === value) changeDrafts(without(latest.current, questionId));
  };
  const show = async (data: StudyAttempt) => {
    await queryClient.cancelQueries({ queryKey: key });
    queryClient.setQueryData(key, data);
  };
  const shared = { mutationKey: key, scope: { id: `study-attempt-${attemptId}` }, networkMode: "always" } as const;

  const answer = useMutation({
    ...shared,
    mutationFn: ({ questionId, value }: { questionId: string; value: string }) => answerStudyQuestion(attemptId, questionId, value),
    onSuccess: async (data, { questionId, value }) => {
      await show(data);
      dropDraft(questionId, value);
      setErrors((current) => without(current, questionId));
      // Grading a written answer uses points.
      if (data.kind === "quiz") void queryClient.invalidateQueries({ queryKey: studyKeys.points() });
    },
    onError: (error, { questionId }) => {
      const code = studyErrorCode(error);
      // Finished on another device, or the time ran out: show where it stands.
      if (code === "attempt_closed" || code === "time_over") void queryClient.invalidateQueries({ queryKey: key });
      else setErrors((current) => ({ ...current, [questionId]: attemptErrorText(code) }));
    },
  });

  const submit = useMutation({
    ...shared,
    mutationFn: async () => {
      const saved = queryClient.getQueryData<StudyAttempt>(key);
      for (const [questionId, draft] of Object.entries(latest.current)) {
        const value = draft.trim();
        const question = saved?.questions.find((item) => item.id === questionId);
        if (!value || !question || question.result || question.response === value) continue;
        // When the time is already over the server finishes with what it has.
        await answerStudyQuestion(attemptId, questionId, value).catch((error: unknown) => {
          if (studyErrorCode(error) !== "time_over" && studyErrorCode(error) !== "attempt_closed") throw error;
        });
      }
      return submitStudyAttempt(attemptId);
    },
    onSuccess: async (data) => {
      changeDrafts({});
      setErrors({});
      await show(data);
    },
  });

  const save = (questionId: string) => {
    window.clearTimeout(timers.current.get(questionId));
    timers.current.delete(questionId);
    const value = latest.current[questionId]?.trim();
    if (value === undefined) return;
    const question = attempt?.questions.find((item) => item.id === questionId);
    // Nothing typed, or the text that is already saved: the saved answer stays.
    if (!value || (attempt?.kind === "exam" && question?.response === value)) changeDrafts(without(latest.current, questionId));
    else answer.mutate({ questionId, value });
  };

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => window.clearTimeout(timer));
  }, []);

  // Its score is new to the item's history and to what to review.
  const status = attempt?.status;
  const before = useRef(status);
  useEffect(() => {
    if (before.current && before.current !== status) {
      void queryClient.invalidateQueries({ queryKey: studyKeys.artifact(artifactId) });
      void queryClient.invalidateQueries({ queryKey: studyKeys.weakTopics() });
      void queryClient.invalidateQueries({ queryKey: studyKeys.points() });
    }
    before.current = status;
  }, [artifactId, queryClient, status]);

  const { mutate } = submit;
  return {
    attempt,
    loadedAt: query.dataUpdatedAt,
    loadError: query.isError && !attempt ? attemptErrorText(studyErrorCode(query.error)) : null,
    reload: query.refetch,
    valueOf: (questionId: string) => drafts[questionId] ?? attempt?.questions.find((item) => item.id === questionId)?.response ?? "",
    errors,
    saving: useIsMutating({ mutationKey: key }) > 0,
    /** The question whose answer is on its way. */
    sending: answer.isPending ? answer.variables.questionId : null,
    pick: (questionId: string, value: string) => {
      changeDrafts({ ...latest.current, [questionId]: value });
      save(questionId);
    },
    type: (questionId: string, value: string) => {
      changeDrafts({ ...latest.current, [questionId]: value });
      if (attempt?.kind !== "exam") return;
      window.clearTimeout(timers.current.get(questionId));
      timers.current.set(questionId, window.setTimeout(() => save(questionId), TYPING_PAUSE_MS));
    },
    save,
    submit: useCallback(() => mutate(), [mutate]),
    submitting: submit.isPending,
    submitError: submit.isError ? attemptErrorText(studyErrorCode(submit.error)) : null,
  };
}
