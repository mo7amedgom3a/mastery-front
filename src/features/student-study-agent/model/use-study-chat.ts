"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { textDir } from "@/components/content/bidi";
import { ApiError } from "@/lib/api/client";
import {
  cancelStudyTurn,
  limitsFromError,
  startStudyTurn,
  streamStudyTurn,
  studyErrorCode,
  studyKeys,
  studyQueries,
  type StudyConversationDetail,
  type StudyHome,
  type StudyLimits,
  type StudyMessage,
  type StudyMode,
  type StudyModeSettings,
  type StudyTurnEvent,
} from "@/lib/api/study";
import { studentMemoryKeys } from "@/lib/api/student-memory";
import { followTurn } from "@/lib/api/turn-stream";
import { createRequestId } from "@/lib/customer-tracking";
import { trackAi } from "@/lib/observability/behavior";

import { MAX_MESSAGE } from "./copy";
import type { StudyScope } from "./scope";

/** The answer being written: what the agent is doing, and its text so far (a preview until `final`). */
export type LiveTurn = { runId: string; steps: string[]; text: string; lost: boolean };

export type ChatSetup = { mode: StudyMode; settings: Record<string, string>; scope: StudyScope };

const isRunning = (message: StudyMessage) => message.status === "queued" || message.status === "running";

function sendErrorText(error: unknown): string {
  switch (studyErrorCode(error)) {
    case "limit_reached":
      return "انتهت رسائلك لليوم.";
    case "points_used_up":
      return "لا تكفي نقاطك لهذه الرسالة.";
    case "conversation_busy":
      return "انتظر حتى تكتمل الإجابة الحالية، ثم أرسل رسالتك.";
    case "conversation_not_found":
      return "هذه المحادثة محذوفة. ابدأ محادثة جديدة.";
    case "disabled":
      return "ماستري الذكي غير متاح حاليًا.";
  }
  if (error instanceof ApiError && error.status === 429) return "أرسلت رسائل كثيرة خلال وقت قصير. انتظر قليلًا ثم حاول مجددًا.";
  return "تعذّر إرسال رسالتك. تحقق من اتصالك ثم حاول مجددًا.";
}

/**
 * One conversation. The messages live in the query cache; a message still being answered is followed over
 * SSE, so a reload, another tab or coming back to the conversation picks the same answer up where it is.
 */
export function useStudyChat({
  conversationId,
  setup,
  onStarted,
}: {
  conversationId: string | null;
  /** Used only for the first message; after that the conversation keeps its own. */
  setup: ChatSetup;
  onStarted: (conversationId: string) => void;
}) {
  const queryClient = useQueryClient();
  const detail = useQuery({ ...studyQueries.conversation(conversationId ?? ""), enabled: conversationId !== null });
  const [live, setLive] = useState<LiveTurn | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stopping, setStopping] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const sending = useRef(false);
  /** The message sent from this tab, so its reply is counted once however many tabs follow it. */
  const sent = useRef<{ runId: string; at: number } | null>(null);

  const messages = conversationId ? (detail.data?.messages ?? []) : [];
  const runningId = messages.find(isRunning)?.run_id ?? null;

  const setLimits = useCallback(
    (limits: StudyLimits | null | undefined) => {
      if (limits) queryClient.setQueryData<StudyHome>(studyKeys.home(), (home) => (home ? { ...home, limits } : home));
    },
    [queryClient],
  );

  useEffect(() => {
    if (!runningId || !conversationId) return;
    const controller = new AbortController();
    const settle = (changes: Partial<StudyMessage>) =>
      queryClient.setQueryData<StudyConversationDetail>(studyKeys.conversation(conversationId), (current) =>
        current
          ? { ...current, messages: current.messages.map((item) => (item.run_id === runningId ? { ...item, ...changes } : item)) }
          : current,
      );
    const update = (change: (turn: LiveTurn) => LiveTurn) =>
      setLive((turn) => change(turn?.runId === runningId ? turn : { runId: runningId, steps: [], text: "", lost: false }));
    const trackReply = (status: string) => {
      if (sent.current?.runId !== runningId) return;
      trackAi("ai_reply_received", "study", { conversation_id: conversationId, status, duration_ms: Date.now() - sent.current.at });
      sent.current = null;
    };
    const onEvent = (event: StudyTurnEvent) => {
      if (event.type === "accepted") update((turn) => ({ ...turn, steps: [], text: "", lost: false }));
      else if (event.type === "progress") {
        update((turn) => (turn.steps.at(-1) === event.label ? turn : { ...turn, steps: [...turn.steps, event.label] }));
      } else if (event.type === "text_reset") update((turn) => ({ ...turn, text: "" }));
      else if (event.type === "text") update((turn) => ({ ...turn, text: turn.text + event.delta }));
      else if (event.type === "final") {
        const { kind, text, citations, suggestions, follow_ups, search_query = null, artifacts = [], plan = null, learning_path = null, memory = null } = event;
        trackReply(kind);
        settle({ status: "done", answer: { kind, text, citations, suggestions, follow_ups, search_query, artifacts, plan, learning_path, memory } });
        if (artifacts.length > 0) {
          void queryClient.invalidateQueries({ queryKey: studyKeys.artifacts() });
          void queryClient.invalidateQueries({ queryKey: studyKeys.home() });
        }
        if (memory) {
          void queryClient.invalidateQueries({ queryKey: studyKeys.memory() });
          // The same notes, on «رؤى التعلم».
          void queryClient.invalidateQueries({ queryKey: studentMemoryKeys.all });
        }
        // The agent may have marked a lesson as studied.
        void queryClient.invalidateQueries({ queryKey: [...studyKeys.all, "outline"] });
      } else {
        trackReply(event.code === "stopped" ? "cancelled" : "failed");
        settle({ status: event.code === "stopped" ? "cancelled" : "failed", error_code: event.code });
        // A failed answer gives its message back.
        void queryClient.invalidateQueries({ queryKey: studyKeys.home() });
      }
      if (event.type === "final" || event.type === "error") void queryClient.invalidateQueries({ queryKey: studyKeys.points() });
    };
    update((turn) => ({ ...turn, lost: false }));
    followTurn<StudyTurnEvent>({
      follow: (after, onFrame, signal) => streamStudyTurn(runningId, after, onFrame, signal),
      onEvent,
      signal: controller.signal,
    })
      .then((ended) => {
        if (!ended && !controller.signal.aborted) update((turn) => ({ ...turn, lost: true }));
      })
      .catch(() => {
        // Gone, or the session ended: the saved conversation says what happened.
        update((turn) => ({ ...turn, lost: true }));
        void queryClient.invalidateQueries({ queryKey: studyKeys.conversation(conversationId) });
      })
      .finally(() => {
        if (!controller.signal.aborted) setStopping(false);
      });
    return () => controller.abort();
  }, [runningId, conversationId, queryClient, attempt]);

  /**
   * False when the message was not accepted (the composer keeps it). `fresh` asks in a new conversation
   * about those sources, whichever one is open.
   */
  const send = async (raw: string, fresh?: StudyScope): Promise<boolean> => {
    const target = fresh ? null : conversationId;
    const message = raw.trim();
    if (!message || message.length > MAX_MESSAGE || sending.current || (runningId && !fresh)) return false;
    sending.current = true;
    setError(null);
    setPending(message);
    const body = {
      message,
      client_request_id: createRequestId(),
      locale: textDir(message) === "ltr" ? ("en" as const) : ("ar" as const),
      conversation_id: target,
      mode: setup.mode,
      ...(target ? {} : { settings: setup.settings as StudyModeSettings, scope: fresh ?? setup.scope }),
    };
    try {
      // A lost reply is repeated once: the same request id can't start a second answer.
      const started = await startStudyTurn(body).catch((cause: unknown) => {
        if (cause instanceof ApiError && cause.status < 500) throw cause;
        return startStudyTurn(body);
      });
      setLimits(started.limits);
      sent.current = { runId: started.run_id, at: Date.now() };
      trackAi("ai_message_sent", "study", { conversation_id: started.conversation_id });
      const now = new Date().toISOString();
      const added: StudyMessage = { run_id: started.run_id, status: "running", question: message, answer: null, error_code: null, created_at: now };
      queryClient.setQueryData<StudyConversationDetail>(studyKeys.conversation(started.conversation_id), (current) => ({
        ...(current ?? {
          conversation_id: started.conversation_id,
          title: null,
          mode: setup.mode,
          settings: setup.settings,
          file_ids: [],
          ...(fresh ?? setup.scope),
          created_at: now,
        }),
        last_message_at: now,
        messages: [...(current?.messages ?? []), added],
      }));
      void queryClient.invalidateQueries({ queryKey: studyKeys.conversations() });
      if (!target) onStarted(started.conversation_id);
      return true;
    } catch (cause) {
      setLimits(limitsFromError(cause));
      setError(sendErrorText(cause));
      if (studyErrorCode(cause) === "points_used_up") {
        trackAi("ai_points_used_up", "study", { conversation_id: target });
        void queryClient.invalidateQueries({ queryKey: studyKeys.points() });
      }
      if (conversationId && studyErrorCode(cause) === "conversation_busy") {
        void queryClient.invalidateQueries({ queryKey: studyKeys.conversation(conversationId) });
      }
      return false;
    } finally {
      sending.current = false;
      setPending(null);
    }
  };

  const stop = async () => {
    if (!runningId) return;
    setStopping(true);
    try {
      await cancelStudyTurn(runningId);
    } catch {
      setStopping(false);
      setError("تعذّر إيقاف الإجابة.");
    }
  };

  return {
    conversation: conversationId ? detail.data : undefined,
    loading: conversationId !== null && detail.isPending,
    loadError: conversationId !== null && detail.isError && !detail.data ? detail.error : null,
    messages,
    pending,
    live: live && live.runId === runningId ? live : null,
    busy: pending !== null || runningId !== null,
    running: runningId !== null,
    stopping,
    error,
    send,
    stop,
    reconnect: () => setAttempt((value) => value + 1),
    clearError: () => setError(null),
  };
}
