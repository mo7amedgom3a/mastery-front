"use client";

import { Check, ClipboardList, Lightbulb, LoaderCircle, RotateCcw, SendHorizontal, Sparkles, X } from "lucide-react";
import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";

import { SummarizedMarker } from "@/components/content/summarized-marker";
import { Button } from "@/components/ui/button";
import { answersText, QuestionForm, type FormQuestion } from "@/components/ui/question-form";
import { AdvisorAgent } from "@/features/advisor/components/advisor-agent";
import { AdvisorMarkdown } from "@/features/advisor/components/advisor-markdown";
import { ApiError } from "@/lib/api/client";
import { getLearningPathConversation, type LearningPath, type LearningPathMessage } from "@/lib/api/learning-paths";
import { cn } from "@/lib/cn";
import { formatCount, formatNumber } from "@/lib/format";
import { trackAi } from "@/lib/observability/behavior";

import { streamPlannerTurn, type PlannerBrief, type PlannerEvent, type PlannerInsight, type PlannerMode } from "../model/stream";
import { PlannerCost, PlannerPointsUsedUp, plannerErrorText, usePlannerPoints } from "./planner-points";

const MAX_MESSAGE = 1500;
const BUILD_NOW_TEXT = "ابنِ المسار الآن بما تعرفه";

/** The needs-analysis slots, in the order the planner asks about them. */
const BRIEF_LABELS: [keyof PlannerBrief | "budget", string][] = [
  ["goal", "هدفك"],
  ["current_level", "مستواك الحالي"],
  ["role_context", "دورك الحالي"],
  ["weaknesses", "نقاط تحتاج تقوية"],
  ["root_causes", "أسبابها"],
  ["strengths", "نقاط قوتك"],
  ["weekly_hours", "وقتك الأسبوعي"],
  ["budget", "ميزانيتك الشهرية"],
  ["deadline", "الموعد المطلوب"],
  ["preferred_format", "طريقة التعلّم المفضلة"],
  ["prior_learning", "ما تعلّمته سابقًا"],
  ["success_measure", "كيف تقيس النجاح"],
];
const REQUIRED_SLOTS = 6;
const STEP_FORMS = { one: "خطوة واحدة", two: "خطوتان", few: "خطوات", many: "خطوة" } as const;

type ChatMessage =
  /** `summarized`: the planner reads the messages above this one as a summary (long conversations). */
  | { id: string; role: "student"; text: string; summarized?: boolean }
  | { id: string; role: "planner"; text: string; options?: string[]; questions?: FormQuestion[]; insights?: string[]; tone?: "error" };

type Progress = { key: string; label: string; done: boolean; ok: boolean };

/** The chat builds or re-plans whole paths; precise edits live in the builder's AI box. */
type ChatMode = Exclude<PlannerMode, "edit">;

const STARTERS: Record<ChatMode, string[]> = {
  build: ["أريد مسارًا لأصبح مدير مبيعات", "أبدأ من الصفر في التسويق الرقمي", "أريد تطوير مهاراتي في القيادة"],
  replan: ["تأخرت عن الخطة، أعد جدولتها", "ميزانيتي تغيّرت", "أريد التركيز على التطبيق العملي"],
};

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

/** Above the form: only the first line, the questions are in the form itself. */
const askText = (text: string, questions?: readonly FormQuestion[]) => (questions?.length ? (questions.length > 1 ? text.split("\n")[0] : "بقي سؤال واحد قبل أن أبني مسارك:") : text);

function pathText(title: string, steps: number | null | undefined): string {
  const count = steps ? `: ${formatCount(steps, STEP_FORMS)}` : "";
  return `جهّزت لك «**${title}**»${count}. راجعه بالأسفل، ثم ابدأه أو اطلب تعديلًا.`;
}

/** A saved conversation (latest session) as chat messages. */
function restoredMessages(items: readonly LearningPathMessage[]): ChatMessage[] {
  return items.map((item) =>
    item.role === "student"
      ? { id: newId(), role: "student", text: item.text, summarized: item.summarized ?? false }
      : {
          id: newId(),
          role: "planner",
          text: item.kind === "path" ? pathText(item.text, item.steps) : askText(item.text, item.questions),
          questions: item.questions ?? [],
          options: item.options ?? [],
          insights: item.insights ?? [],
          tone: item.kind === "unavailable" ? "error" : undefined,
        },
  );
}

function insightTexts(items: readonly PlannerInsight[] | undefined): string[] {
  return (items ?? []).map((item) => item.text).filter(Boolean).slice(0, 8);
}

function errorText(error: unknown): string {
  if (error instanceof ApiError && error.status === 429) return "أرسلت طلبات كثيرة خلال وقت قصير. انتظر قليلًا ثم حاول مجددًا.";
  if (error instanceof ApiError && error.status === 404) return "مخطِّط المسار غير متاح حاليًا.";
  return "تعذّر الوصول لمخطِّط المسار. حاول مجددًا بعد قليل.";
}

/**
 * The planner conversation. Each message is one agent turn (server-sent events); the turn ends with
 * a question (quick replies) or a saved path, which `onPath` hands to the page. The latest
 * conversation is restored on load, so a student can leave and continue later.
 */
export function PlannerChat({
  mode,
  hasPath,
  onPath,
  onTurnEnd,
  onClose,
  initialDraft,
}: {
  mode: ChatMode;
  hasPath: boolean;
  onPath: (path: LearningPath) => void;
  /** After every turn (the planner may have remembered something new). */
  onTurnEnd?: () => void;
  onClose?: () => void;
  /** Typed into the box when the chat opens (e.g. the pace and budget the student previewed). */
  initialDraft?: string;
}) {
  const [sessionId, setSessionId] = useState(newId);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [draft, setDraft] = useState(initialDraft ?? "");
  const [busy, setBusy] = useState(false);
  const [understood, setUnderstood] = useState<string[]>([]);
  const [brief, setBrief] = useState<PlannerBrief | null>(null);
  const [restoring, setRestoring] = useState(true);
  const abort = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement | null>(null);
  // Set once the student acts, so a late restore never overwrites a new conversation.
  const touched = useRef(false);
  // The summary version the chat shows a marker for: a newer one moves the marker to the latest message.
  const summaryVersion = useRef(0);
  const plannerPoints = usePlannerPoints();

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => trackAi("ai_opened", "learning_path", { surface: mode }), [mode]);
  useEffect(() => {
    const controller = new AbortController();
    getLearningPathConversation(undefined, { signal: controller.signal })
      .then((conversation) => {
        if (touched.current || !conversation.session_id || conversation.messages.length === 0) return;
        setSessionId(conversation.session_id);
        setMessages(restoredMessages(conversation.messages));
        summaryVersion.current = conversation.summary_version ?? 0;
        if (conversation.brief) setBrief(conversation.brief as PlannerBrief);
      })
      .catch(() => {
        // No saved conversation to show: the chat simply starts fresh.
      })
      .finally(() => {
        if (!controller.signal.aborted) setRestoring(false);
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    // Scroll the log itself, never the page around it.
    const box = log.current;
    if (box) box.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
  }, [messages, progress, understood]);

  const onEvent = (event: PlannerEvent) => {
    if (event.type === "tool_call") {
      const key = `${event.step ?? ""}-${event.name}`;
      setProgress((items) => (items.some((item) => item.key === key) ? items : [...items, { key, label: event.label, done: false, ok: true }]));
      const found = insightTexts(event.insights);
      if (found.length > 0) setUnderstood((items) => [...items, ...found.filter((text) => !items.includes(text))]);
    } else if (event.type === "tool_result") {
      const key = `${event.step ?? ""}-${event.name}`;
      setProgress((items) => items.map((item) => (item.key === key ? { ...item, done: true, ok: event.ok } : item)));
    } else if (event.type === "final") {
      const { reply } = event;
      const summary = reply.context;
      if (summary?.summarized && summary.summary_version > summaryVersion.current) {
        summaryVersion.current = summary.summary_version;
        // Folded while the student waited: one marker, above the message just sent.
        setMessages((items) => {
          const last = items.findLastIndex((item) => item.role === "student");
          return items.map((item, index) => (item.role === "student" ? { ...item, summarized: index === last } : item));
        });
      }
      const insights = insightTexts(reply.insights);
      if (reply.brief) setBrief(reply.brief);
      if (reply.kind === "ask") {
        setMessages((items) => [...items, { id: newId(), role: "planner", text: askText(reply.question, reply.questions), options: reply.options, questions: reply.questions, insights }]);
      } else if (reply.kind === "path") {
        setMessages((items) => [...items, { id: newId(), role: "planner", text: pathText(reply.title, reply.steps), insights }]);
      } else {
        setMessages((items) => [
          ...items,
          {
            id: newId(),
            role: "planner",
            text: reply.text,
            options: "options" in reply ? reply.options : undefined,
            insights,
            tone: reply.kind === "unavailable" ? "error" : undefined,
          },
        ]);
      }
      if (event.path) onPath(event.path);
    } else if (event.type === "error") {
      const text = plannerErrorText(event, "تعذّر إكمال الخطة الآن. حاول مجددًا بعد قليل.");
      setMessages((items) => [...items, { id: newId(), role: "planner", text, tone: "error" }]);
    }
  };

  const send = async (raw: string, action?: "build_now") => {
    const message = raw.trim().slice(0, MAX_MESSAGE);
    if (!message || busy || plannerPoints.blocked) return;
    touched.current = true;
    setMessages((items) => [...items, { id: newId(), role: "student", text: message }]);
    setDraft("");
    setProgress([]);
    setUnderstood([]);
    setBusy(true);
    const controller = new AbortController();
    abort.current = controller;
    try {
      await streamPlannerTurn({ message, sessionId, mode, locale: "ar", action }, onEvent, controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) setMessages((items) => [...items, { id: newId(), role: "planner", text: errorText(error), tone: "error" }]);
    } finally {
      if (abort.current === controller) abort.current = null;
      setBusy(false);
      setProgress([]);
      setUnderstood([]);
      plannerPoints.refresh();
      onTurnEnd?.();
    }
  };

  const restart = () => {
    abort.current?.abort();
    touched.current = true;
    setSessionId(newId());
    setMessages([]);
    setBrief(null);
    setProgress([]);
    setUnderstood([]);
    setBusy(false);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(draft);
  };

  const last = messages.at(-1);
  const questions = !busy && last?.role === "planner" ? last.questions ?? [] : [];
  const lastOptions = !busy && !questions.length && last?.role === "planner" ? last.options ?? [] : [];
  // While the needs analysis still has questions, the student may stop it and get the path now.
  const canBuildNow = mode === "build" && !busy && messages.at(-1)?.role === "planner" && Boolean(brief?.missing_required?.length);

  return (
    <section aria-labelledby="planner-chat-title" className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-4 md:p-5">
      <header className="flex items-center gap-3">
        <AdvisorAgent mood={busy ? "thinking" : "idle"} variant="compact" className="size-10 shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 id="planner-chat-title" className="m-0 text-base font-bold">
            {mode === "replan" ? "إعادة تخطيط المسار" : "مخطِّط المسار الذكي"}
          </h2>
          <p className="m-0 text-sm text-fg-muted">
            {mode === "replan"
              ? "أخبرني بما تغيّر، وسأعيد بناء خطتك من تقدّمك الحالي."
              : "أخبرني بهدفك، وسأقرأ تقدّمك وأبني لك مسارًا يناسب وقتك وميزانيتك."}
          </p>
        </div>
        {messages.length > 0 ? (
          <Button size="sm" variant="ghost" onClick={restart} aria-label="محادثة جديدة">
            <RotateCcw aria-hidden="true" className="size-4" />
          </Button>
        ) : null}
        {onClose ? (
          <Button size="sm" variant="ghost" onClick={onClose} aria-label="إغلاق المخطِّط">
            <X aria-hidden="true" className="size-4" />
          </Button>
        ) : null}
      </header>

      {mode === "build" && brief ? <BriefCard brief={brief} /> : null}

      <div ref={log} role="log" aria-live="polite" aria-busy={busy} className="flex max-h-[28rem] flex-col gap-3 overflow-y-auto">
        {restoring && messages.length === 0 ? (
          <p className="m-0 flex items-center gap-2 text-sm text-fg-muted">
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            نستعيد محادثتك السابقة…
          </p>
        ) : null}
        {!restoring && messages.length === 0 ? (
          <div className="flex flex-wrap gap-2">
            {STARTERS[mode].map((starter) => (
              <button
                key={starter}
                type="button"
                onClick={() => void send(starter)}
                className="cursor-pointer rounded-full border border-line bg-transparent px-3 py-1.5 font-[inherit] text-sm text-fg hover:border-fg"
              >
                {starter}
              </button>
            ))}
          </div>
        ) : null}
        {messages.map((message, index) => (
          <Fragment key={message.id}>
          {message.role === "student" && message.summarized && index > 0 ? (
            <SummarizedMarker hint="يتذكّر المخطِّط ملخّص رسائلك السابقة، ويقرأ ما بعد هذا الخط كما هو." />
          ) : null}
          <div
            className={cn(
              "max-w-[85%] rounded-panel px-3 py-2 text-sm leading-7",
              message.role === "student" ? "self-start bg-ink text-white" : "self-end border border-line",
              message.role === "planner" && message.tone === "error" && "border-coral text-coral",
            )}
          >
            {message.role === "planner" ? <AdvisorMarkdown source={message.text} dir="rtl" /> : message.text}
            {message.role === "planner" && message.insights && message.insights.length > 0 ? <Understood items={message.insights} /> : null}
          </div>
          </Fragment>
        ))}
        {busy ? (
          <ul className="m-0 flex list-none flex-col gap-1.5 self-end p-0 text-sm text-fg-muted" aria-label="ما يفعله المخطِّط الآن">
            {progress.length === 0 ? (
              <li className="flex items-center gap-2">
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                يفكّر…
              </li>
            ) : (
              progress.map((item) => (
                <li key={item.key} className="flex items-center gap-2">
                  {item.done ? (
                    <Check aria-hidden="true" className={cn("size-4", item.ok ? "text-accent" : "text-fg-muted")} />
                  ) : (
                    <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  )}
                  {item.label}
                </li>
              ))
            )}
            {understood.length > 0 ? (
              <li className="rounded-panel border border-line px-3 py-2 text-fg">
                <Understood items={understood} />
              </li>
            ) : null}
          </ul>
        ) : null}
      </div>

      {questions.length > 0 && last ? (
        <QuestionForm key={last.id} questions={questions} busy={busy || plannerPoints.blocked} onSubmit={(answers) => void send(answersText(questions, answers))} />
      ) : null}

      {lastOptions.length > 0 || canBuildNow ? (
        <div className="flex flex-wrap gap-2" aria-label="ردود سريعة">
          {lastOptions.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => void send(option)}
              className="cursor-pointer rounded-full border border-accent bg-transparent px-3 py-1.5 font-[inherit] text-sm text-fg hover:bg-accent/10"
            >
              {option}
            </button>
          ))}
          {canBuildNow ? (
            <button
              type="button"
              onClick={() => void send(BUILD_NOW_TEXT, "build_now")}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-transparent px-3 py-1.5 font-[inherit] text-sm text-fg-muted hover:border-fg hover:text-fg"
            >
              <Sparkles aria-hidden="true" className="size-3.5" />
              {BUILD_NOW_TEXT}
            </button>
          ) : null}
        </div>
      ) : null}

      {plannerPoints.points && plannerPoints.blocked ? <PlannerPointsUsedUp points={plannerPoints.points} /> : null}
      {plannerPoints.points && !plannerPoints.blocked ? <PlannerCost points={plannerPoints.points} /> : null}

      <form onSubmit={submit} className="flex items-end gap-2">
        <label htmlFor="planner-chat-input" className="sr-only">
          رسالتك للمخطِّط
        </label>
        <textarea
          id="planner-chat-input"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void send(draft);
            }
          }}
          maxLength={MAX_MESSAGE}
          rows={2}
          placeholder={hasPath ? "اطلب تعديلًا، مثل: ميزانيتي ٣٠٠ ريال شهريًا" : "مثال: أريد أن أصبح مدير مبيعات، ميزانيتي ٥٠٠ ريال شهريًا"}
          className="min-h-11 flex-1 resize-none rounded-panel border border-line bg-surface-alt px-3 py-2 font-[inherit] text-sm text-fg"
          disabled={busy || plannerPoints.blocked}
        />
        <Button type="submit" disabled={busy || plannerPoints.blocked || !draft.trim()} aria-label="إرسال">
          {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <SendHorizontal aria-hidden="true" className="size-4 rtl:-scale-x-100" />}
        </Button>
      </form>
    </section>
  );
}

/** "What I understood": the pain points, weaknesses and goals the planner recorded this turn. */
function Understood({ items }: { items: readonly string[] }) {
  return (
    <details className="mt-2 border-t border-line pt-2 text-xs leading-6 text-fg-muted" open={items.length <= 3}>
      <summary className="flex cursor-pointer list-none items-center gap-1.5 font-medium text-fg">
        <Lightbulb aria-hidden="true" className="size-3.5 text-accent" />
        فهمت عنك ({formatNumber(items.length)})
      </summary>
      <ul className="m-0 mt-1 flex list-disc flex-col gap-0.5 ps-5">
        {items.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
    </details>
  );
}

function briefValue(brief: PlannerBrief, slot: keyof PlannerBrief | "budget"): string | null {
  if (brief.declined?.includes(slot)) return "فضّلت عدم الإجابة";
  if (slot === "budget") return brief.missing_required?.includes("budget") ? null : "مسجّلة";
  const value = brief[slot];
  if (Array.isArray(value)) return value.length ? value.join("، ") : null;
  return typeof value === "string" && value.trim() ? value : null;
}

/** "What I know about you": the needs analysis so far, and what the planner still needs before it builds. */
function BriefCard({ brief }: { brief: PlannerBrief }) {
  const known = BRIEF_LABELS.map(([slot, label]) => [label, briefValue(brief, slot)] as const).filter(([, value]) => value);
  const missing = new Set(brief.missing_required ?? []);
  const missingLabels = BRIEF_LABELS.filter(([slot]) => missing.has(slot)).map(([, label]) => label);
  const done = Math.max(0, REQUIRED_SLOTS - missing.size);
  if (known.length === 0 && missingLabels.length === 0) return null;
  return (
    <details className="rounded-panel border border-line bg-surface-alt px-3 py-2 text-sm" open={missingLabels.length > 0}>
      <summary className="flex cursor-pointer list-none items-center gap-2 font-medium">
        <ClipboardList aria-hidden="true" className="size-4 text-accent" />
        <span className="flex-1">ما فهمته عنك</span>
        <span className="text-xs text-fg-muted">
          {brief.may_build ? "جاهز لبناء المسار" : `${formatNumber(done)} من ${formatNumber(REQUIRED_SLOTS)}`}
        </span>
      </summary>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-(--fill-soft)"
        role="progressbar"
        aria-label="اكتمال تحليل احتياجاتك"
        aria-valuemin={0}
        aria-valuemax={REQUIRED_SLOTS}
        aria-valuenow={done}
      >
        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${(done / REQUIRED_SLOTS) * 100}%` }} />
      </div>
      {known.length > 0 ? (
        <dl className="m-0 mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs leading-6">
          {known.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-fg-muted">{label}</dt>
              <dd className="m-0">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {missingLabels.length > 0 ? (
        <p className="m-0 mt-2 text-xs leading-6 text-fg-muted">بقي أن أعرف: {missingLabels.join("، ")}</p>
      ) : null}
    </details>
  );
}
