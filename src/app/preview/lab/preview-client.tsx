"use client";

import { useCallback, useRef, useState } from "react";

import { QueryProvider } from "@/components/providers/query-provider";
import { BlocksLab, type StudioPlayed, type StudioTalked } from "@/features/labs/components/blocks/blocks-lab";
import { SchemaLab } from "@/features/labs/components/schema/schema-lab";
import type { LabAction, LabRuntime, LiveLabRuntime } from "@/features/labs/api";
import { useStudioChannel } from "@/features/preview/use-studio-channel";

type RenderMessage = {
  source: "mastery-studio";
  type: "render";
  /** Schema-engine draft. */
  lab?: LabRuntime;
  /** Blocks-engine draft (runtime shape) and the stage (page id) to open. */
  blocks?: LiveLabRuntime;
  page_id?: string | null;
};

/** The admin's answer to `play`: the draft run through the real engine, or `null` when it could not. */
type PlayedMessage = { type: "played"; id: number; result?: StudioPlayed | null };

/** The admin's answer to `talk`: a live character's reply to the draft, or `null` when it could not. */
type TalkedMessage = { type: "talked"; id: number; result?: StudioTalked | null };

const PLAY_TIMEOUT_MS = 15_000;
/** A model writes the reply: it takes longer than playing actions. */
const TALK_TIMEOUT_MS = 60_000;

type Draft =
  | { kind: "schema"; lab: LabRuntime }
  | { kind: "blocks"; runtime: LiveLabRuntime; pageId: string | null };

/**
 * The admin Studio frames this page and posts the draft lab with
 * `{ source: "mastery-studio", type: "render", lab }` (schema engine) or
 * `{ source: "mastery-studio", type: "render", blocks, page_id }` (blocks engine, one stage).
 * It renders the learner view without writing sessions, attempts or analytics.
 */
export function LabPreviewPage() {
  const [draft, setDraft] = useState<Draft | null>(null);
  const waiting = useRef(new Map<number, (result: StudioPlayed | null) => void>());
  const talking = useRef(new Map<number, (result: StudioTalked | null) => void>());
  const asked = useRef(0);

  const post = useStudioChannel((message) => {
    if (message.type === "played") {
      const played = message as unknown as PlayedMessage;
      const done = waiting.current.get(played.id);
      waiting.current.delete(played.id);
      done?.(played.result && typeof played.result === "object" ? played.result : null);
      return;
    }
    if (message.type === "talked") {
      const talked = message as unknown as TalkedMessage;
      const done = talking.current.get(talked.id);
      talking.current.delete(talked.id);
      done?.(talked.result && typeof talked.result === "object" ? talked.result : null);
      return;
    }
    const data = message as unknown as RenderMessage;
    if (data.type !== "render") return;
    if (data.blocks) setDraft({ kind: "blocks", runtime: data.blocks, pageId: data.page_id ?? null });
    else if (data.lab) setDraft({ kind: "schema", lab: data.lab });
  });

  // The draft has no session: the admin that frames this page plays the actions through the same
  // engine a learner's run uses (nothing is saved) and answers with the run state.
  const play = useCallback(
    (actions: LabAction[]) =>
      new Promise<StudioPlayed | null>((resolve) => {
        asked.current += 1;
        const id = asked.current;
        const timer = setTimeout(() => {
          waiting.current.delete(id);
          resolve(null);
        }, PLAY_TIMEOUT_MS);
        waiting.current.set(id, (result) => {
          clearTimeout(timer);
          resolve(result);
        });
        post({ type: "play", id, actions });
      }),
    [post],
  );

  // A live character of the draft: the admin asks the real model (nothing is saved, nobody is charged).
  const talk = useCallback(
    (persona: string, text: string, actions: LabAction[]) =>
      new Promise<StudioTalked | null>((resolve) => {
        asked.current += 1;
        const id = asked.current;
        const timer = setTimeout(() => {
          talking.current.delete(id);
          resolve(null);
        }, TALK_TIMEOUT_MS);
        talking.current.set(id, (result) => {
          clearTimeout(timer);
          resolve(result);
        });
        post({ type: "talk", id, persona, text, actions });
      }),
    [post],
  );

  if (!draft) {
    return (
      <div className="grid min-h-screen place-items-center bg-surface p-8 text-center text-fg-muted" dir="rtl">
        <div className="flex flex-col items-center gap-4">
          <div className="size-9 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <div className="flex flex-col gap-1">
            <p className="text-base font-semibold text-fg">جارٍ تجهيز معاينة المختبر…</p>
            <p className="text-sm text-fg-muted">في انتظار تعريف المختبر من لوحة التحكم</p>
          </div>
        </div>
      </div>
    );
  }

  if (draft.kind === "blocks") {
    return (
      <div className="bg-surface" dir="rtl">
        {/* A new stage remounts the runner so it opens on that page; edits to the same stage keep its state. */}
        {/* The debrief scorecard suggests courses through React Query, as on the real lab pages. */}
        <QueryProvider>
          <BlocksLab key={draft.pageId ?? "first"} runtime={draft.runtime} studio={{ pageId: draft.pageId, play, talk }} />
        </QueryProvider>
      </div>
    );
  }

  return (
    <div className="bg-surface">
      <SchemaLab runtime={draft.lab} preview />
    </div>
  );
}
