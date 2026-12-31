"use client";

import { createContext, useContext, type ReactNode } from "react";

import type { LabAiHistory, LabCondition, LabPersona, LabRunResult, LiveAiSpec, LiveBlock } from "../../../api";
import {
  renderText,
  visibleWhen,
  type DecisionOption,
  type RunState,
  type ServerRunState,
  type VariableSpec,
} from "../../../model/blocks-state";
import type { SurfaceRequest } from "../../surface/surface-frame";

/** The runner's answer to a `surface` request: the run as the server now holds it, or why it refused. */
export type SurfaceAnswer = { server?: ServerRunState | null; refused?: string } | void;

/** A character's answer, and where the run went with it (a signal may move the run on or end it). */
export type KitAiAnswer = {
  reply: string;
  signals: string[];
  mode: "live" | "scripted" | "off_scene";
  turns: number;
  maxTurns: number;
  /** The page the run moved to with this reply, when it is not the one on screen. */
  moved: string | null;
  ended: boolean;
};

/** The live-AI side of a run: the characters the learner writes to and the answers they hand in. */
export type KitAi = {
  /** What the lab declares (public part), or null for a lab without live AI. */
  spec: LiveAiSpec | null;
  /** `live`: a model answers; `scripted`: the characters' written replies; null: not started yet. */
  mode: "live" | "scripted" | null;
  /** False where nobody can answer (a draft shown without the builder). */
  available: boolean;
  /** Rejects with a `LabAiError`. `clientTurnId` makes a resend count once. */
  talk: (
    persona: string,
    text: string,
    options: { clientTurnId: string; onDelta?: (text: string) => void; onReset?: () => void },
  ) => Promise<KitAiAnswer>;
  history: (persona: string) => Promise<LabAiHistory | null>;
  /** Hand in an open answer. `refused`: why the server did not take it. */
  submit: (key: string, value: string) => Promise<{ ok: boolean; refused?: string }>;
  /** Go where a reply moved the run (the learner reads the reply first). */
  proceed: (answer: Pick<KitAiAnswer, "moved" | "ended">) => void;
};

/**
 * What every live-kit renderer can read and do. `BlocksLab` owns the run state and provides this;
 * renderers never talk to the session directly, so the same components work in the admin preview
 * (offline) and in a recorded run.
 */
export type KitRuntime = {
  state: RunState;
  specs: VariableSpec[];
  context: Record<string, unknown>;
  locale: "ar" | "en";
  /** Localized text with placeholders filled. */
  text: (value: unknown) => string;
  visible: (conditions?: LabCondition[] | null) => boolean;
  /** Record a decision (choice, reply, clause). `navigate` leaves the page via next_page. */
  decide: (block: LiveBlock, key: string, option: DecisionOption, navigate?: boolean) => void;
  submitTask: (
    block: LiveBlock,
    task: { rows?: string[]; placement?: Record<string, string>; cells?: Record<string, string | number> },
  ) => void;
  emit: (block: LiveBlock, name: string, payload: Record<string, unknown>) => void;
  /**
   * What a `surface` block asks for: a declared event, the next page, a page by id, or the end of
   * the run. The server decides; the answer is the run state after it.
   */
  surface: (block: LiveBlock, request: SurfaceRequest) => Promise<SurfaceAnswer>;
  /** The page on screen. */
  page: string | null;
  /** The finished run, while the lab's result page shows (charts, `{{result.*}}`, `lab.result`). */
  result: LabRunResult | null;
  /** Where the lab's uploaded files are served (`asset:<key>` in custom UI). */
  assetsBase: string | null;
  /** A key for this run in this tab: custom UI keeps its small `lab.save()` snapshot under it. */
  runKey: string | null;
  goTo: (pageId: string) => void;
  /** The scenario's people (name, role), for blocks that show one. */
  personas: LabPersona[];
  ai: KitAi;
  renderBlocks: (blocks: LiveBlock[]) => ReactNode;
};

const KitContext = createContext<KitRuntime | null>(null);

export const KitProvider = KitContext.Provider;

export function useKit(): KitRuntime {
  const value = useContext(KitContext);
  if (!value) throw new Error("useKit must be used inside BlocksLab");
  return value;
}

export function localizedValue(value: unknown, locale: "ar" | "en" = "ar"): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const preferred = record[locale];
    if (typeof preferred === "string" && preferred.trim()) return preferred;
    if (typeof record.ar === "string") return record.ar;
  }
  return "";
}

export function makeText(context: Record<string, unknown>, locale: "ar" | "en") {
  return (value: unknown) => renderText(localizedValue(value, locale), context);
}

export function makeVisible(context: Record<string, unknown>) {
  return (conditions?: LabCondition[] | null) => visibleWhen(conditions ?? undefined, context);
}

export const TONE_CLASS: Record<string, string> = {
  neutral: "border-line bg-surface",
  info: "border-sky/50 bg-sky/10",
  success: "border-green/50 bg-green/10",
  warning: "border-yellow/60 bg-yellow/15",
  danger: "border-pink/50 bg-pink/10",
};

export const TONE_TEXT: Record<string, string> = {
  neutral: "text-fg-muted",
  info: "text-fg",
  success: "text-fg",
  warning: "text-fg",
  danger: "text-fg",
};
