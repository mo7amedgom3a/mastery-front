"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";

import { ApiError } from "@/lib/api/client";

import type { LabAction, LabAiHistory, LabAiTurn, LabCompletionRequest, LabSession, LiveLabRuntime } from "../contract";
import { isLabLockedError, labErrorMessage } from "../errors";
import { getLabAiHistory, sendLabAiTurn, toLabAiError } from "../services/ai";
import { labKeys } from "../services/labs";
import { abandonLabSession, completeLabSession, sendLabAction, startLabSession } from "../services/sessions";
import type { LabResult } from "../../model/types";
import { useLabRunTarget } from "./lab-run-context";

type CompleteFallback = () => LabResult;

/** Why a run could not start, when the reason is the lab's live AI (the page offers points or sign-in). */
export type LabStartRefusal = { code: "points_used_up" | "ai_sign_in_required" | "ai_unavailable"; needed?: number; available?: number };

function startRefusal(cause: unknown): LabStartRefusal | null {
  if (!(cause instanceof ApiError)) return null;
  const detail = cause.details.detail;
  const body = (detail && typeof detail === "object" ? detail : {}) as { code?: unknown; needed?: unknown; available?: unknown };
  if (body.code !== "points_used_up" && body.code !== "ai_sign_in_required" && body.code !== "ai_unavailable") return null;
  return {
    code: body.code,
    needed: typeof body.needed === "number" ? body.needed : undefined,
    available: typeof body.available === "number" ? body.available : undefined,
  };
}

const START_REFUSED: Record<LabStartRefusal["code"], string> = {
  points_used_up: "لا تكفي نقاطك لبدء هذا المعمل: فيه محادثة حية بالذكاء الاصطناعي.",
  ai_sign_in_required: "هذا المعمل فيه محادثة حية بالذكاء الاصطناعي. سجّل الدخول لتبدأه.",
  ai_unavailable: "المحادثة الحية غير متاحة الآن. حاول بعد قليل.",
};

export type LabSessionOptions = {
  preview?: boolean;
  source?: string;
  assignment_id?: string;
};

/**
 * One lab run against the labs API.
 *
 * The bespoke lab components still own their local engine state; this hook records the meaningful
 * actions in order, starts/resumes the server session, and completes it. Completion falls back to
 * the existing local scorer if the mock/API is unavailable, so a learner never loses a debrief.
 */
export function useLabSession(runnerSlug: string, options: LabSessionOptions = {}) {
  // In live mode a bespoke runner may play a scenario of another API lab (see LabRunProvider).
  const target = useLabRunTarget();
  const slug = target?.apiSlug ?? runnerSlug;
  const scenarioKey = target?.scenarioKey;
  const previewToken = target?.previewToken;
  const [session, setSession] = useState<LabSession | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<LabStartRefusal | null>(null);
  const sessionRef = useRef<LabSession | null>(null);
  const startRef = useRef<Promise<LabSession> | null>(null);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const queryClient = useQueryClient();

  const ensure = useCallback(async (): Promise<LabSession> => {
    if (sessionRef.current) return sessionRef.current;
    startRef.current ??= startLabSession(slug, {
      preview: options.preview,
      source: options.source,
      assignment_id: options.assignment_id,
      scenario_key: scenarioKey,
      preview_token: previewToken,
    }).then(
      (started) => {
        sessionRef.current = started;
        setSession(started);
        return started;
      },
      (cause: unknown) => {
        if (isLabLockedError(cause)) {
          // The lab needs a plan: mark the cached runtime locked so the lab page swaps to the paywall.
          startRef.current = null;
          queryClient.setQueriesData<LiveLabRuntime>({ queryKey: labKeys.detail(slug) }, (data) =>
            data && typeof data === "object" && "card" in data ? { ...data, access: cause.access } : data,
          );
        }
        throw cause;
      },
    );
    return startRef.current;
  }, [slug, scenarioKey, previewToken, options.preview, options.source, options.assignment_id, queryClient]);

  const start = useCallback(async (): Promise<LabSession> => {
    setError(null);
    setRefusal(null);
    try {
      return await ensure();
    } catch (cause) {
      const refused = startRefusal(cause);
      // A refused start can be tried again (after buying points or signing in).
      if (refused) startRef.current = null;
      setRefusal(refused);
      setError(refused ? START_REFUSED[refused.code] : labErrorMessage(cause));
      throw cause;
    }
  }, [ensure]);

  /**
   * Record one action, in order, and return what the server answered (`effects`: the page and the
   * run state it now holds). `null` when the action could not be recorded; the error is shown.
   */
  const act = useCallback(
    (action: LabAction): Promise<Record<string, unknown> | null> => {
      const run = async () => {
        try {
          const current = await ensure();
          const seq = current.state.seq;
          const result = await sendLabAction(current.session_id, {
            client_action_id: `${current.session_id}-${seq}-${action.type}`,
            seq,
            action,
          });
          sessionRef.current = result.session;
          setSession(result.session);
          return result.effects ?? null;
        } catch (cause) {
          setError(labErrorMessage(cause));
          return null;
        }
      };
      const answer = queueRef.current.then(run, run);
      queueRef.current = answer.then(() => undefined);
      return answer;
    },
    [ensure],
  );

  const send = useCallback((action: LabAction): Promise<void> => act(action).then(() => undefined), [act]);

  /**
   * One message to a live character, in order with the run's other actions: the turn is an action
   * the server records itself, so the session it answers with carries the next sequence number.
   * Rejects with a `LabAiError`; the caller shows it next to the conversation.
   */
  const talk = useCallback(
    (
      persona: string,
      text: string,
      options: { clientTurnId: string; onDelta?: (text: string) => void; onReset?: () => void },
    ): Promise<LabAiTurn> => {
      const run = async () => {
        try {
          const current = await ensure();
          const turn = await sendLabAiTurn(
            { sessionId: current.session_id, persona, text, clientTurnId: options.clientTurnId },
            (event) => (event.type === "delta" ? options.onDelta?.(event.text) : options.onReset?.()),
          );
          sessionRef.current = turn.session;
          setSession(turn.session);
          return turn;
        } catch (cause) {
          throw toLabAiError(cause);
        }
      };
      const answer = queueRef.current.then(run, run);
      queueRef.current = answer.then(
        () => undefined,
        () => undefined,
      );
      return answer;
    },
    [ensure],
  );

  /** The conversation with one character so far; null when it cannot be read (the block starts empty). */
  const aiHistory = useCallback(
    async (persona: string): Promise<LabAiHistory | null> => {
      try {
        await queueRef.current;
        const current = await ensure();
        return await getLabAiHistory(current.session_id, persona);
      } catch {
        return null;
      }
    },
    [ensure],
  );

  const complete = useCallback(
    async (payload: LabCompletionRequest, fallback: CompleteFallback): Promise<LabResult> => {
      setPending(true);
      setError(null);
      try {
        await queueRef.current;
        const current = await ensure();
        const result = await completeLabSession(current.session_id, payload);
        sessionRef.current = { ...current, status: "completed" };
        setSession(sessionRef.current);
        return {
          scorecard: result.scorecard,
          xp: result.attempt?.xp ?? result.xp ?? 0,
          newBadges: result.new_badges,
          pre: result.attempt?.pre ?? payload.pre,
          post: result.attempt?.post ?? payload.post,
          run: result.result ?? null,
        };
      } catch (cause) {
        // Degraded mode: the local scorer is the same rubric; the attempt will not reach the mock DB.
        setError(labErrorMessage(cause));
        return fallback();
      } finally {
        setPending(false);
      }
    },
    [ensure],
  );

  const reset = useCallback(async (): Promise<void> => {
    const current = sessionRef.current;
    sessionRef.current = null;
    startRef.current = null;
    setSession(null);
    setError(null);
    setRefusal(null);
    if (current && current.status === "in_progress") {
      await abandonLabSession(current.session_id).catch(() => undefined);
    }
  }, []);

  return {
    session,
    pending,
    error,
    refusal,
    start,
    send,
    act,
    talk,
    aiHistory,
    complete,
    reset,
    enterPhase: (phaseId: string) => send({ type: "phase.enter", phase_id: phaseId }),
    submitQuiz: (phase: "pre" | "post", answers: number[]) => send({ type: "quiz.submit", phase, answers }),
    choose: (graphId: string, nodeId: string, choiceId: string) =>
      send({ type: "dialogue.choose", graph_id: graphId, node_id: nodeId, choice_id: choiceId }),
    submitForm: (phaseId: string, values: Record<string, unknown>) =>
      send({ type: "form.submit", phase_id: phaseId, values }),
    simulateStep: (phaseId: string, decision: Record<string, unknown>) =>
      send({ type: "simulator.step", phase_id: phaseId, decision }),
    redline: (phaseId: string, clauseId: string, optionId: string) =>
      send({ type: "document.redline", phase_id: phaseId, clause_id: clauseId, option_id: optionId }),
    updateCrm: (phaseId: string, entry: Record<string, unknown>) => send({ type: "crm.update", phase_id: phaseId, entry }),
    setCommitment: (phaseId: string, value: string) => send({ type: "commitment.set", phase_id: phaseId, value }),
  };
}

export type LabSessionHandle = ReturnType<typeof useLabSession>;
