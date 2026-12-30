import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { answersText, type FormAnswer } from "@/components/ui/question-form";
import { ApiError } from "@/lib/api/client";
import { useAuthStore } from "@/lib/auth/store";
import { trackAi } from "@/lib/observability/behavior";

import { sameProduct, type AdvisorProductFocus, type ProductSuggestion } from "./product-focus";
import { isGuestLimit, streamAdvisor } from "./stream";
import { applyTraceEvent } from "./trace";
import type { AdvisorAnswer, AdvisorQuestionGroup, AdvisorSuggestion, AgentMood, ChatMessage } from "./types";

const EXPANDED_KEY = "ma-advisor-expanded";
/** How long the face smiles after an answer lands. */
const JOY_MS = 1600;
/** The longest question the backend takes. */
const MAX_QUESTION = 1000;

export type AdvisorTab = "advisor" | "support";
/** Why sign-in is asked for; `guest_limit`: today's free product questions are used. */
export type AdvisorLoginReason = AdvisorTab | "guest_limit" | "better_answers";

/** What the support form starts with when a question is handed over from the chat. */
export type SupportDraft = { subject: string; description: string };

type AskOptions = {
  suggested?: boolean;
  analysisAction?: "recommend_now";
  /** A suggested product question, by its id. */
  suggestion?: ProductSuggestion;
  /** A submitted question form. It answers the advisor's own questions, so a guest may send it too. */
  answers?: FormAnswer[];
  /** Ask about this product instead of the chat's current one (a retry of an older question). */
  product?: AdvisorProductFocus | null;
};

type AdvisorState = {
  pendingAction: "recommend_now" | undefined;
  open: boolean;
  expanded: boolean;
  /** Which face of the widget is showing: the AI advisor or customer support. */
  tab: AdvisorTab;
  messages: ChatMessage[];
  /** The backend conversation the next question continues; null starts a new one. */
  conversationId: string | null;
  busy: boolean;
  mood: AgentMood;
  /** A guest's own question, held until they sign in. */
  pendingQuestion: string | null;
  /** The product that question was about. */
  pendingProduct: AdvisorProductFocus | null;
  loginOpen: boolean;
  /** Who opened the sign-in dialog, so it can speak about the right thing. */
  loginReason: AdvisorLoginReason;
  /** The guest's email from the support form, pre-filled when they choose to sign in. */
  supportEmail: string;
  /** Not persisted; dropped when the visitor goes back to the chat. */
  supportDraft: SupportDraft | null;
  /** The suggested questions; a guest may ask these (they are answered from cache). Not persisted. */
  suggestions: AdvisorSuggestion[];
  /** «الأسئلة الشائعة» by topic; empty with a backend that does not send them yet. */
  questionGroups: AdvisorQuestionGroup[];
  /** The product of the page on screen. Not persisted: the page sets it. */
  pageProduct: AdvisorProductFocus | null;
  /** The product the chat is about; null for general questions. */
  focus: AdvisorProductFocus | null;
  /** The page product the visitor turned away from ("general questions"): typed questions there stay general. */
  generalOn: AdvisorProductFocus | null;
  /** The text in the composer. Not persisted. */
  draft: string;

  setOpen: (open: boolean) => void;
  setTab: (tab: AdvisorTab) => void;
  /** Opens the support tab on a new ticket with these fields filled in. */
  openTicket: (draft: SupportDraft) => void;
  toggleExpanded: () => void;
  setSuggestions: (suggestions: AdvisorSuggestion[], groups?: AdvisorQuestionGroup[]) => void;
  setSupportEmail: (email: string) => void;
  /** Opens sign-in from the customer-support tab, carrying the email they just used. */
  openSupportLogin: (email: string) => void;
  /** `suggested`: picked from the suggestions list, so a guest may ask it without signing in. */
  ask: (question: string, options?: AskOptions) => Promise<void>;
  /** Sends the question form of the message `id`, all answers at once. */
  submitForm: (id: string, answers: FormAnswer[]) => Promise<void>;
  setDraft: (draft: string) => void;
  /** The page's product appeared (or, with null, that product's page was left). */
  setPageProduct: (product: AdvisorProductFocus | null) => void;
  /** Makes the chat about `product` (null: general questions). Earlier messages stay on screen; the backend starts a new conversation. */
  setFocus: (product: AdvisorProductFocus | null) => void;
  /** Back to general questions, also on the page of a product. */
  askGenerally: () => void;
  /** Opens the chat on a product: its page's "ask the advisor" block. */
  openAbout: (product: AdvisorProductFocus, draft?: string) => void;
  /** Opens the chat from the floating button: an empty chat is about the page's product. */
  openFromLauncher: () => void;
  /** Asks the held question again, in a new conversation; called once the guest has signed in. */
  resumePending: () => void;
  closeLogin: () => void;
  openLogin: (reason?: AdvisorLoginReason) => void;
  startNewChat: () => void;
};

let controller: AbortController | null = null;
let joyTimer: ReturnType<typeof setTimeout> | undefined;

const messageId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));

function readExpanded(): boolean {
  try {
    return localStorage.getItem(EXPANDED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeExpanded(expanded: boolean): void {
  try {
    localStorage.setItem(EXPANDED_KEY, expanded ? "1" : "0");
  } catch {
    // Private mode: the size simply isn't remembered.
  }
}

/** Questions about the catalog that came back without a single product, or no usable answer at all. */
const CATALOG_INTENTS = new Set(["course_search", "product_details", "study_plan", "career_advice", "off_topic"]);

/** Answers that already say "I don't know" and offer their own choices. */
const SELF_GUIDED_SOURCES = new Set(["unknown", "no_match"]);

function needsCatalogGuide(answer: AdvisorAnswer, aboutProduct: boolean): boolean {
  // An answer about the open product recommends others only when asked to: no cards is not "no results".
  if (aboutProduct) return false;
  if (answer.mode === "reasoning" || answer.clarification_needed || answer.needs_analysis || answer.learning_path) return false;
  if (SELF_GUIDED_SOURCES.has(answer.source)) return false;
  if (!answer.answer.trim() || answer.source === "degraded") return true;
  return answer.products.length === 0 && CATALOG_INTENTS.has(answer.intent);
}

/** Below the kit's 600px breakpoint the panel covers the page: following a link closes it. */
export function closeAdvisorOnSmallScreen(): void {
  if (typeof window !== "undefined" && window.matchMedia("(max-width: 599px)").matches) {
    useAdvisorStore.getState().setOpen(false);
  }
}

const sameQuestion = (a: string, b: string) => a.trim().replace(/\s+/g, " ") === b.trim().replace(/\s+/g, " ");
/** One of the listed questions, also when it comes as a follow-up under an answer: open to guests. */
const isCommonQuestion = ({ suggestions, questionGroups }: Pick<AdvisorState, "suggestions" | "questionGroups">, question: string) =>
  [...suggestions.map((item) => item.question), ...questionGroups.flatMap((group) => group.questions)].some((item) => sameQuestion(item, question));

/** Signed in, for the gate. A check still in flight is waited for, so a signed-in visitor is never asked to sign in. */
async function isSignedIn(): Promise<boolean> {
  const auth = useAuthStore.getState();
  if (auth.status === "idle" || auth.status === "loading") {
    try {
      return Boolean(await auth.bootstrap());
    } catch {
      return false;
    }
  }
  return auth.status === "authenticated";
}

export const useAdvisorStore = create<AdvisorState>()(
  persist(
    (set, get) => {
      /** Updates the assistant message `id` in place. */
      const patch = (id: string, update: Partial<Extract<ChatMessage, { role: "assistant" }>>) =>
        set((state) => ({
          messages: state.messages.map((message) => (message.id === id && message.role === "assistant" ? { ...message, ...update } : message)),
        }));

      const finish = (id: string, answer: AdvisorAnswer, aboutProduct: boolean) => {
        const questions = answer.clarification?.questions ?? [];
        patch(id, {
          // The form shows the questions themselves; the text carries them for apps without it.
          text: questions.length ? (answer.clarification?.intro ?? answer.answer) : answer.answer,
          form: questions.length ? { questions } : undefined,
          mode: answer.mode,
          needsAnalysis: answer.needs_analysis ?? undefined,
          status: "done",
          products: answer.products,
          followUps: questions.length ? [] : answer.clarification?.options ?? answer.follow_up_questions,
          clarification: Boolean(answer.clarification),
          showCatalog: needsCatalogGuide(answer, aboutProduct),
          source: answer.source,
          learningPath: answer.learning_path ?? undefined,
          contact: answer.contact ?? undefined,
        });
        set({ conversationId: answer.conversation_id, mood: "joy" });
        clearTimeout(joyTimer);
        joyTimer = setTimeout(() => {
          if (get().mood === "joy") set({ mood: "idle" });
        }, JOY_MS);
      };

      const send = async (question: string, options: { analysisAction?: "recommend_now"; suggestion?: ProductSuggestion; answers?: FormAnswer[]; product: AdvisorProductFocus | null }) => {
        const { analysisAction, suggestion, answers } = options;
        const product = options.product ?? undefined;
        controller?.abort();
        const current = new AbortController();
        controller = current;
        const questionId = messageId();
        const answerId = messageId();
        set((state) => ({
          busy: true,
          // Advising: the agent "speaks" for the whole run — retrieval, tool calls and the streamed answer.
          mood: "speaking",
          messages: [
            ...state.messages,
            { id: questionId, role: "user", text: question },
            { id: answerId, role: "assistant", text: "", status: "streaming", question, product, suggestion, answers },
          ],
        }));
        let finished = false;
        const startedAt = Date.now();
        const about = product ? { product_type: product.type, product_slug: product.slug } : {};
        const trackReply = (status: string, conversationId = get().conversationId) =>
          trackAi("ai_reply_received", "advisor", { ...about, conversation_id: conversationId, status, duration_ms: Date.now() - startedAt });
        try {
          await streamAdvisor(
            // No mode: the agent picks a direct answer or a needs diagnosis for every turn.
            { question, conversationId: get().conversationId, locale: "ar", analysisAction, answers, product, suggestion },
            (event) => {
              const current = get().messages.find((item) => item.id === answerId);
              if (current?.role === "assistant") {
                const trace = applyTraceEvent(current.trace ?? [], event);
                if (trace !== (current.trace ?? [])) patch(answerId, { trace });
              }
              if (event.type === "run_started") {
                set({ conversationId: event.conversation_id });
                trackAi("ai_message_sent", "advisor", { ...about, conversation_id: event.conversation_id });
              } else if (event.type === "token") {
                const message = get().messages.find((item) => item.id === answerId);
                patch(answerId, { text: (message?.text ?? "") + event.text });
              } else if (event.type === "final") {
                finished = true;
                finish(answerId, event.answer, Boolean(product));
                trackReply("done", event.answer.conversation_id);
              } else if (event.type === "error") {
                // A conversation the backend won't continue (closed, another account's): the next question starts fresh.
                finished = true;
                trackReply("failed");
                patch(answerId, { status: "error", error: "failed", showCatalog: !product });
                // A failed form is sent again to the conversation that asked it.
                set(answers ? { mood: "idle" } : { conversationId: null, mood: "idle" });
              }
            },
            current.signal,
          );
          if (!finished) {
            trackReply("failed");
            patch(answerId, { status: "error", error: "failed", showCatalog: !product });
            set({ mood: "idle" });
          }
        } catch (error) {
          if (current.signal.aborted) return;
          if (isGuestLimit(error)) {
            // Not answered: the question waits, with its product, for the guest to sign in.
            set((state) => ({
              messages: state.messages.filter((message) => message.id !== questionId && message.id !== answerId),
              pendingQuestion: question,
              pendingProduct: product ?? null,
              loginOpen: true,
              loginReason: "guest_limit",
              mood: "idle",
            }));
            return;
          }
          trackReply("failed");
          patch(answerId, { status: "error", error: error instanceof ApiError && error.status === 429 ? "rate_limited" : "failed" });
          set({ mood: "idle" });
        } finally {
          if (controller === current) {
            controller = null;
            set({ busy: false });
          }
        }
      };

      return {
        pendingAction: undefined,
        open: false,
        expanded: false,
        tab: "advisor",
        messages: [],
        conversationId: null,
        busy: false,
        mood: "idle",
        pendingQuestion: null,
        pendingProduct: null,
        loginOpen: false,
        loginReason: "advisor",
        supportEmail: "",
        supportDraft: null,
        suggestions: [],
        questionGroups: [],
        pageProduct: null,
        focus: null,
        generalOn: null,
        draft: "",

        setOpen: (open) => set(open ? { open, expanded: readExpanded() } : { open }),
        setTab: (tab) => set(tab === "advisor" ? { tab, supportDraft: null } : { tab }),
        openTicket: (supportDraft) => set({ tab: "support", supportDraft }),
        setSupportEmail: (supportEmail) => set({ supportEmail }),
        toggleExpanded: () => {
          const expanded = !get().expanded;
          writeExpanded(expanded);
          set({ expanded });
        },
        setSuggestions: (suggestions, questionGroups = []) => set({ suggestions, questionGroups }),
        setDraft: (draft) => set({ draft }),
        setPageProduct: (pageProduct) => {
          set((state) => ({ pageProduct, generalOn: pageProduct && !sameProduct(pageProduct, state.generalOn) ? null : state.generalOn }));
          // The chat was opened before the page's block was ready, or carried here still empty: it is about this product.
          const { open, focus, messages } = get();
          if (pageProduct && open && !focus && messages.length === 0) get().setFocus(pageProduct);
        },

        setFocus: (product) => {
          if (product) set({ generalOn: null });
          if (sameProduct(get().focus, product)) return;
          // An answer still arriving belongs to the previous subject: stop it, keeping what was written.
          controller?.abort();
          controller = null;
          set((state) => {
            const kept = state.messages.flatMap((message): ChatMessage[] => {
              if (message.role !== "assistant" || message.status !== "streaming") return [message];
              return message.text ? [{ ...message, status: "done" }] : [{ ...message, status: "error", error: "failed" }];
            });
            // Two changes in a row leave one line, for the last of them.
            const history = kept.at(-1)?.role === "focus" ? kept.slice(0, -1) : kept;
            return {
              focus: product,
              conversationId: null,
              busy: false,
              mood: "idle",
              messages: history.length ? [...history, { id: messageId(), role: "focus", text: product?.title ?? "", product }] : [],
            };
          });
        },

        askGenerally: () => {
          get().setFocus(null);
          set((state) => ({ generalOn: state.pageProduct }));
        },

        openAbout: (product, draft) => {
          get().setFocus(product);
          get().setOpen(true);
          set({ tab: "advisor", ...(draft === undefined ? {} : { draft }) });
        },

        openFromLauncher: () => {
          if (get().messages.length === 0) get().setFocus(get().pageProduct);
          get().setOpen(true);
        },

        ask: async (raw, options) => {
          const question = raw.trim();
          if (!question || get().busy) return;
          if (options?.answers) return send(question, { answers: options.answers, product: null });
          const product = options?.product === undefined ? get().focus : options.product;
          // Product questions are open to guests: the server counts the typed ones and answers `guest_limit` past the allowance.
          const open = !options?.analysisAction && product !== null;
          const suggested = open || (!options?.analysisAction && (options?.suggested || isCommonQuestion(get(), question)));
          if (!suggested && !(await isSignedIn())) {
            set({ pendingQuestion: question, pendingProduct: product, pendingAction: options?.analysisAction, loginOpen: true, loginReason: "advisor" });
            return;
          }
          await send(question, { analysisAction: options?.analysisAction, suggestion: product ? options?.suggestion : undefined, product });
        },

        submitForm: async (id, answers) => {
          const message = get().messages.find((item) => item.id === id);
          if (message?.role !== "assistant" || !message.form || get().busy) return;
          patch(id, { form: { ...message.form, sent: true } });
          await get().ask(answersText(message.form.questions, answers).slice(0, MAX_QUESTION), { answers });
        },

        resumePending: () => {
          const question = get().pendingQuestion;
          const action = get().pendingAction;
          const product = get().pendingProduct;
          set({ loginOpen: false, pendingQuestion: null, pendingProduct: null, pendingAction: undefined });
          if (!question) return;
          // A new session for the signed-in visitor, starting with the question they asked.
          get().setFocus(product);
          set({ conversationId: null });
          void send(question, { analysisAction: action, product });
        },
        closeLogin: () => set({ loginOpen: false }),
        openLogin: (loginReason = "advisor") => set({ loginOpen: true, loginReason }),
        openSupportLogin: (email) => set({ loginOpen: true, loginReason: "support", supportEmail: email }),

        startNewChat: () => {
          controller?.abort();
          controller = null;
          set((state) => ({
            messages: [],
            // On the product's own page a new chat is still about it.
            focus: sameProduct(state.focus, state.pageProduct) ? state.focus : null,
            draft: "",
            conversationId: null,
            busy: false,
            mood: "idle",
            pendingQuestion: null,
            pendingProduct: null,
            pendingAction: undefined,
            loginOpen: false,
            loginReason: "advisor",
            supportEmail: "",
            supportDraft: null,
          }));
        },
      };
    },
    {
      name: "ma-advisor",
      version: 1,
      // Per tab and session: the chat follows the visitor around the site, not into tomorrow.
      storage: createJSONStorage(() => sessionStorage),
      partialize: ({ open, tab, messages, conversationId, pendingQuestion, pendingProduct, pendingAction, focus }) => ({
        focus,
        pendingProduct,
        pendingAction,
        open,
        tab,
        conversationId,
        pendingQuestion,
        // An answer still streaming when the page reloads never finishes; it comes back as failed, ready to retry.
        messages: messages.map((message) =>
          message.role === "assistant" && message.status === "streaming" ? { ...message, status: "error" as const, error: "failed" as const } : message,
        ),
      }),
      // Hydrate after mount: server HTML and the first client render must both see the closed widget.
      skipHydration: true,
    },
  ),
);

/** Whether the form of the message `id` can still be sent: not sent, and no later answer made it unnecessary. */
export function isFormOpen(messages: readonly ChatMessage[], id: string): boolean {
  const index = messages.findIndex((message) => message.id === id);
  const message = messages[index];
  if (message?.role !== "assistant" || !message.form || message.form.sent) return false;
  return !messages.slice(index + 1).some((later) => later.role === "focus" || (later.role === "assistant" && Boolean(later.needsAnalysis)));
}

/** What a typed question is about: the product of the page on screen, else the chat's own subject. */
export const typedSubject = ({ pageProduct, generalOn, focus }: Pick<AdvisorState, "pageProduct" | "generalOn" | "focus">) =>
  pageProduct && !sameProduct(pageProduct, generalOn) ? pageProduct : focus;

let hydration: Promise<void> | null = null;

export function rehydrateAdvisor(): Promise<void> {
  hydration ??= Promise.resolve(useAdvisorStore.persist.rehydrate()).then(() => {
    if (useAdvisorStore.getState().open) useAdvisorStore.setState({ expanded: readExpanded() });
  });
  return hydration;
}

// Signing out ends the chat: the next visitor at this screen must not read it. Signing in elsewhere
// (another tab) answers a question that was waiting for it.
useAuthStore.subscribe((state, previous) => {
  if (previous.status === "authenticated" && state.status === "unauthenticated") useAdvisorStore.getState().startNewChat();
  if (state.status === "authenticated" && previous.status !== "authenticated" && useAdvisorStore.getState().pendingQuestion) {
    useAdvisorStore.getState().resumePending();
  }
});
