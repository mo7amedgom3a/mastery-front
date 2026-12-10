"use client";

import { create } from "zustand";

import {
  streamCopilotTurn,
  type ChangedDraft,
  type CopilotContext,
  type CopilotEvent,
} from "./stream";

export type CopilotStep = { id: string; label: string; ok: boolean | null; message?: string };

export type CopilotMessage =
  | { id: string; role: "user"; text: string }
  | {
      id: string;
      role: "assistant";
      text: string;
      steps: CopilotStep[];
      suggestions: string[];
      question: { question: string; options: string[] } | null;
      changed: ChangedDraft[];
      error: "daily_limit" | "unavailable" | "failed" | null;
      done: boolean;
    };

type CopilotState = {
  open: boolean;
  context: CopilotContext;
  messages: CopilotMessage[];
  busy: boolean;
  /** Prefill for the composer when an editor opens the panel with a starter prompt. */
  seed: string;
  /** Bumped when the assistant saved a draft: editors and lists reload. */
  changedTick: number;
  lastChanged: ChangedDraft[];
  /** When `lastChanged` was set (ms). */
  changedAt: number;
  controller: AbortController | null;
  setOpen: (open: boolean) => void;
  toggle: () => void;
  setContext: (context: CopilotContext) => void;
  openWith: (context: CopilotContext, seed?: string) => void;
  clearSeed: () => void;
  send: (text: string) => Promise<void>;
  stop: () => void;
  reset: () => void;
};

const ERROR_TEXT: Record<"daily_limit" | "unavailable" | "failed", string> = {
  daily_limit: "وصلت إلى حد الاستخدام اليومي للمساعد. يمكنك المتابعة غدًا.",
  unavailable: "المساعد غير متاح الآن. حاول بعد قليل.",
  failed: "حدث خطأ أثناء تنفيذ الطلب. حاول مرة أخرى.",
};

export function copilotErrorText(code: keyof typeof ERROR_TEXT): string {
  return ERROR_TEXT[code];
}

let counter = 0;
const nextId = () => `m${Date.now().toString(36)}${(counter++).toString(36)}`;

export const useExpertCopilot = create<CopilotState>((set, get) => ({
  open: false,
  context: { page: null },
  messages: [],
  busy: false,
  seed: "",
  changedTick: 0,
  lastChanged: [],
  changedAt: 0,
  controller: null,
  setOpen: (open) => set({ open }),
  toggle: () => set((state) => ({ open: !state.open })),
  setContext: (context) => set({ context }),
  openWith: (context, seed = "") => set({ open: true, context, seed }),
  clearSeed: () => set({ seed: "" }),
  stop: () => get().controller?.abort(),
  reset: () => {
    get().controller?.abort();
    set({ messages: [], busy: false, controller: null });
  },
  send: async (raw) => {
    const message = raw.trim();
    if (!message || get().busy) return;
    const history = get()
      .messages.filter((m) => m.text && !(m.role === "assistant" && m.error))
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.text }));
    const assistantId = nextId();
    const controller = new AbortController();
    set((state) => ({
      busy: true,
      controller,
      messages: [
        ...state.messages,
        { id: nextId(), role: "user", text: message },
        { id: assistantId, role: "assistant", text: "", steps: [], suggestions: [], question: null, changed: [], error: null, done: false },
      ],
    }));

    const patch = (update: (m: Extract<CopilotMessage, { role: "assistant" }>) => Partial<Extract<CopilotMessage, { role: "assistant" }>>) =>
      set((state) => ({
        messages: state.messages.map((m) => (m.id === assistantId && m.role === "assistant" ? { ...m, ...update(m) } : m)),
      }));

    const onEvent = (event: CopilotEvent) => {
      switch (event.type) {
        case "tool_call":
          patch((m) => ({ steps: [...m.steps, { id: event.id, label: event.label, ok: null }] }));
          break;
        case "tool_result":
          patch((m) => ({ steps: m.steps.map((s) => (s.id === event.id ? { ...s, ok: event.ok, message: event.message } : s)) }));
          if (event.changed) set((state) => ({ changedTick: state.changedTick + 1, lastChanged: [event.changed!], changedAt: Date.now() }));
          break;
        case "final":
          patch(() => ({
            text: event.question?.question ?? event.text,
            suggestions: event.suggestions ?? [],
            question: event.question,
            changed: event.changed ?? [],
            done: true,
          }));
          if (event.changed?.length) set((state) => ({ changedTick: state.changedTick + 1, lastChanged: event.changed, changedAt: Date.now() }));
          break;
        case "error":
          patch(() => ({ error: event.code, done: true }));
          break;
        default:
          break;
      }
    };

    try {
      await streamCopilotTurn({ message, history, context: get().context }, onEvent, controller.signal);
      patch((m) => (m.done ? {} : { done: true, error: m.text ? null : "failed" }));
    } catch (error) {
      const aborted = controller.signal.aborted;
      const status = (error as { status?: number }).status;
      patch(() => ({ done: true, error: aborted ? null : status === 503 ? "unavailable" : "failed", text: aborted ? "أوقفت الطلب." : "" }));
    } finally {
      set({ busy: false, controller: null });
    }
  },
}));
