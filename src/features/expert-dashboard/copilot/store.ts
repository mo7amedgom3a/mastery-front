"use client";

import { create } from "zustand";

import { ApiError } from "@/lib/api/client";
import { getExpertConversation, type ExpertConversation } from "@/lib/api/expert-workspace";

import {
  streamCopilotTurn,
  type ChangedDraft,
  type CopilotContext,
  type CopilotEvent,
} from "./stream";

export type CopilotStep = { id: string; label: string; ok: boolean | null; message?: string };

type CopilotError = "daily_limit" | "unavailable" | "failed" | "expired";

export type CopilotMessage =
  | {
      id: string;
      role: "user";
      text: string;
      /** The server turn this message started (known once its answer arrives). */
      turnId?: string | null;
      /** The «تم تلخيص المحادثة السابقة» marker goes above this message. */
      summarized?: boolean;
    }
  | {
      id: string;
      role: "assistant";
      text: string;
      steps: CopilotStep[];
      suggestions: string[];
      question: { question: string; options: string[] } | null;
      changed: ChangedDraft[];
      error: CopilotError | null;
      done: boolean;
    };

type CopilotState = {
  open: boolean;
  context: CopilotContext;
  messages: CopilotMessage[];
  /** The server conversation (kept in this browser, so the chat comes back after a reload). */
  conversationId: string | null;
  /** The conversation is being loaded from the server. */
  restoring: boolean;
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
  /** Loads the saved conversation once, when the panel opens with an empty chat. */
  restore: () => Promise<void>;
};

const ERROR_TEXT: Record<CopilotError, string> = {
  daily_limit: "وصلت إلى حد الاستخدام اليومي للمساعد. يمكنك المتابعة غدًا.",
  unavailable: "المساعد غير متاح الآن. حاول بعد قليل.",
  failed: "حدث خطأ أثناء تنفيذ الطلب. حاول مرة أخرى.",
  expired: "لم تعد هذه المحادثة محفوظة. أرسل رسالتك مرة أخرى لتبدأ محادثة جديدة.",
};

const CONVERSATION_KEY = "mastery.expert.copilot.conversation";

function storedConversation(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(CONVERSATION_KEY);
  } catch {
    return null;
  }
}

function storeConversation(id: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (id) window.localStorage.setItem(CONVERSATION_KEY, id);
    else window.localStorage.removeItem(CONVERSATION_KEY);
  } catch {
    // Private mode: the chat simply starts fresh after a reload.
  }
}

/** Marks the user message of `turnId` (the oldest turn still kept word for word) and clears the others. */
function markSummarized(messages: CopilotMessage[], turnId: string | null): CopilotMessage[] {
  if (!turnId || !messages.some((m) => m.role === "user" && m.turnId === turnId)) return messages;
  return messages.map((m) => (m.role === "user" ? { ...m, summarized: m.turnId === turnId } : m));
}

function messagesOf(conversation: ExpertConversation): CopilotMessage[] {
  return conversation.items.flatMap((turn): CopilotMessage[] => [
    { id: `u${turn.turn_id}`, role: "user", text: turn.message, turnId: turn.turn_id, summarized: turn.summarized },
    {
      id: `a${turn.turn_id}`,
      role: "assistant",
      text: turn.question?.question ?? turn.answer ?? "",
      steps: [],
      suggestions: turn.suggestions ?? [],
      question: turn.question,
      changed: turn.changed ?? [],
      error: turn.answer || turn.question ? null : "failed",
      done: true,
    },
  ]);
}

export function copilotErrorText(code: CopilotError): string {
  return ERROR_TEXT[code];
}

let counter = 0;
const nextId = () => `m${Date.now().toString(36)}${(counter++).toString(36)}`;

export const useExpertCopilot = create<CopilotState>((set, get) => ({
  open: false,
  context: { page: null },
  messages: [],
  conversationId: null,
  restoring: false,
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
    storeConversation(null);
    set({ messages: [], conversationId: null, busy: false, controller: null });
  },
  restore: async () => {
    if (get().restoring || get().messages.length || get().busy) return;
    const id = get().conversationId ?? storedConversation();
    if (!id) return;
    set({ restoring: true, conversationId: id });
    try {
      const conversation = await getExpertConversation(id);
      // A message sent meanwhile wins over the restored chat.
      if (get().conversationId === id && !get().messages.length) set({ messages: messagesOf(conversation) });
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 422) && get().conversationId === id) {
        storeConversation(null);
        set({ conversationId: null });
      }
    } finally {
      set({ restoring: false });
    }
  },
  send: async (raw) => {
    const message = raw.trim();
    if (!message || get().busy) return;
    const conversationId = get().conversationId;
    // The server keeps the conversation; the client history only seeds a new one.
    const history = conversationId
      ? []
      : get()
      .messages.filter((m) => m.text && !(m.role === "assistant" && m.error))
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.text }));
    const userId = nextId();
    const assistantId = nextId();
    const controller = new AbortController();
    set((state) => ({
      busy: true,
      controller,
      messages: [
        ...state.messages,
        { id: userId, role: "user", text: message },
        { id: assistantId, role: "assistant", text: "", steps: [], suggestions: [], question: null, changed: [], error: null, done: false },
      ],
    }));

    const patch = (update: (m: Extract<CopilotMessage, { role: "assistant" }>) => Partial<Extract<CopilotMessage, { role: "assistant" }>>) =>
      set((state) => ({
        messages: state.messages.map((m) => (m.id === assistantId && m.role === "assistant" ? { ...m, ...update(m) } : m)),
      }));

    const onEvent = (event: CopilotEvent) => {
      switch (event.type) {
        case "conversation":
          storeConversation(event.conversation_id);
          set({ conversationId: event.conversation_id });
          break;
        case "context_compacted":
          set((state) => ({ messages: markSummarized(state.messages, event.first_kept) }));
          break;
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
          if (event.turn_id) {
            set((state) => ({
              messages: markSummarized(
                state.messages.map((m) => (m.id === userId && m.role === "user" ? { ...m, turnId: event.turn_id } : m)),
                event.context?.first_kept ?? null,
              ),
            }));
          }
          if (event.changed?.length) set((state) => ({ changedTick: state.changedTick + 1, lastChanged: event.changed, changedAt: Date.now() }));
          break;
        case "error":
          if (event.code === "not_found") {
            storeConversation(null);
            set({ conversationId: null });
          }
          patch(() => ({ error: event.code === "not_found" ? "expired" : event.code, done: true }));
          break;
        default:
          break;
      }
    };

    try {
      await streamCopilotTurn({ message, conversation_id: conversationId, history, context: get().context }, onEvent, controller.signal);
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
