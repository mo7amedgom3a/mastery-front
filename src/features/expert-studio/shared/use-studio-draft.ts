"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError } from "@/lib/api/client";
import {
  expertChangeKeys,
  saveExpertDraft,
  submitExpertDraft,
  updateExpertDraft,
  type ExpertChangeRequest,
} from "@/lib/api/expert-changes";
import { expertWorkspaceKeys } from "@/lib/api/expert-workspace";
import { useExpertDraft, type DraftTarget } from "@/features/expert-dashboard/drafts/use-expert-draft";
import { expertSessionKey } from "@/features/expert-dashboard/model/session";

export type SaveState = "saved" | "dirty" | "saving" | "error" | "conflict";

const AUTOSAVE_MS = 1500;
type Payload = Record<string, unknown>;

/**
 * A studio's draft: what is live, the open request, and an autosave of the editor's payload into the
 * expert's private draft (`PUT /experts/me/changes/{id}`), one save at a time with the latest revision.
 * Nothing goes live from here; `submit` sends the draft for a Mastery admin's review.
 *
 * `version` names the saved content the editor opened from. It moves when someone else saved the draft (the
 * assistant): the studio then offers to load it (`incoming`) instead of overwriting what the expert typed.
 */
export function useStudioDraft(target: DraftTarget, options?: { valid?: (payload: Payload) => boolean }) {
  const draft = useExpertDraft(target);
  const queryClient = useQueryClient();
  const [state, setState] = useState<SaveState>("saved");
  const [error, setError] = useState<unknown>(null);
  // The request we last wrote (id + revision); the server's copy may be ahead when the assistant saved.
  const mine = useRef<{ id: string; revision: number } | null>(null);
  const pending = useRef<Payload | null>(null);
  const running = useRef<Promise<ExpertChangeRequest | null> | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const valid = options?.valid;

  // `known` mirrors `mine` for rendering: the version the editor holds.
  const [known, setKnown] = useState<{ id: string; revision: number } | null>(null);
  const remember = useCallback((value: { id: string; revision: number } | null) => {
    mine.current = value;
    setKnown(value);
  }, []);

  const active = draft.active;
  if (active && known?.id !== active.change_request_id && state === "saved") {
    // Opened on an existing draft (or a new post's first save): start from its revision.
    setKnown({ id: active.change_request_id, revision: active.revision });
  }
  useEffect(() => {
    if (known && mine.current?.id !== known.id) mine.current = known;
  }, [known]);
  const incoming = Boolean(active && known && known.id === active.change_request_id && active.revision > known.revision);

  const store = useCallback(
    (request: ExpertChangeRequest) => {
      remember({ id: request.change_request_id, revision: request.revision });
      queryClient.setQueryData(expertChangeKeys.one(request.change_request_id), request);
      void queryClient.invalidateQueries({ queryKey: expertChangeKeys.all });
      void queryClient.invalidateQueries({ queryKey: expertSessionKey });
      void queryClient.invalidateQueries({ queryKey: expertWorkspaceKeys.all });
    },
    [queryClient, remember],
  );

  const write = useCallback(
    async (payload: Payload): Promise<ExpertChangeRequest> => {
      const current = mine.current;
      const request = current
        ? await updateExpertDraft(current.id, { payload, revision: current.revision })
        : await saveExpertDraft({ target_type: target.targetType, target_id: target.targetId ?? null, payload });
      store(request);
      return request;
    },
    [store, target.targetType, target.targetId],
  );

  /** Saves the newest pending payload, then any that arrived meanwhile; null when a save failed. */
  const flush = useCallback(async (): Promise<ExpertChangeRequest | null> => {
    window.clearTimeout(timer.current);
    let last: ExpertChangeRequest | null = null;
    for (;;) {
      if (running.current) {
        await running.current;
        continue;
      }
      const payload = pending.current;
      if (!payload) return last;
      // Never send what the server would refuse (a post with no title): it stays pending until it is valid.
      if (valid && !valid(payload)) return last;
      pending.current = null;
      setState("saving");
      const run = write(payload)
        .then((request) => {
          setError(null);
          setState(pending.current ? "dirty" : "saved");
          return request;
        })
        .catch((err: unknown) => {
          pending.current ??= payload;
          setError(err);
          setState(err instanceof ApiError && err.status === 409 ? "conflict" : "error");
          return null;
        })
        .finally(() => {
          running.current = null;
        });
      running.current = run;
      last = await run;
      if (!last) return null;
    }
  }, [write, valid]);

  /** The editor changed: autosave it shortly (skipped while the payload is invalid, e.g. no title). */
  const change = useCallback(
    (payload: Payload) => {
      pending.current = payload;
      setState("dirty");
      window.clearTimeout(timer.current);
      if (valid && !valid(payload)) return;
      timer.current = window.setTimeout(() => void flush(), AUTOSAVE_MS);
    },
    [flush, valid],
  );

  /** Takes the server's newer draft (the assistant's): the editor reloads it. */
  const acceptIncoming = useCallback(() => {
    window.clearTimeout(timer.current);
    pending.current = null;
    if (active) remember({ id: active.change_request_id, revision: active.revision });
    setState("saved");
  }, [active, remember]);

  /** Keeps the expert's edits: the next save overwrites the assistant's version. */
  const keepMine = useCallback(() => {
    if (active) remember({ id: active.change_request_id, revision: active.revision });
    if (pending.current) void flush();
  }, [active, flush, remember]);

  const [submitting, setSubmitting] = useState(false);
  const submit = useCallback(async (summary?: string) => {
    setSubmitting(true);
    try {
      await flush();
      if (pending.current) return false; // the save failed: its error is shown
      const id = mine.current?.id ?? active?.change_request_id;
      if (!id) return false;
      store(await submitExpertDraft(id, summary));
      setError(null);
      return true;
    } catch (err) {
      setError(err);
      return false;
    } finally {
      setSubmitting(false);
    }
  }, [flush, active, store]);

  const withdraw = useCallback(async () => {
    window.clearTimeout(timer.current);
    pending.current = null;
    await draft.cancel.mutateAsync();
    remember(null);
    setState("saved");
  }, [draft.cancel, remember]);

  // Leaving the page with unsaved work: save it (best effort) and warn.
  useEffect(() => {
    const onLeave = (event: BeforeUnloadEvent) => {
      if (!pending.current) return;
      void flush();
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("beforeunload", onLeave);
      window.clearTimeout(timer.current);
    };
  }, [flush]);

  return {
    ...draft,
    state,
    saveError: error,
    incoming,
    change,
    flush,
    submit,
    submitting,
    withdraw,
    withdrawing: draft.cancel.isPending,
    acceptIncoming,
    keepMine,
    /** The request this studio writes to (a new post's draft id once it exists). */
    requestId: known?.id ?? active?.change_request_id ?? null,
  };
}
