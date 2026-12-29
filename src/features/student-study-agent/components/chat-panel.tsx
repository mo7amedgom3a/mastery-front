"use client";

import { BookOpen, ChevronsLeft, ChevronsRight, FileText, LoaderCircle, MessageSquarePlus, Paperclip, RotateCcw, SendHorizontal, Square, Wifi, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { BidiText } from "@/components/content/bidi";
import { SummarizedMarker } from "@/components/content/summarized-marker";
import { AppLink } from "@/components/ui/app-link";
import { Button, ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { AdvisorAgent } from "@/features/advisor/components/advisor-agent";
import type { StudyAnswer, StudyArtifact, StudyFile, StudyFiles, StudyLimits, StudyMessage, StudyPoints } from "@/lib/api/study";
import { ScrollArrows } from "@/components/ui/scroll-arrows";
import { cn } from "@/lib/cn";
import { formatCount, formatNumber, formatTimeOfDay } from "@/lib/format";

import { artifactKindLabel, artifactProgressText, LONG_MESSAGE, MAX_MESSAGE, MESSAGE_FORMS, turnErrorText } from "../model/copy";
import { messageBlock } from "../model/points";
import type { LiveTurn, useStudyChat } from "../model/use-study-chat";
import { uploadError, useFileUploads, type Upload } from "../model/use-file-uploads";
import { ArtifactIcon } from "./artifact-icon";
import { MorePoints, PointsButton, PointsUsedUp } from "./points";
import { StudyAnswerView, StudyMarkdown } from "./study-answer";

/** Within this distance of the end, the log keeps following the answer as it grows. */
const FOLLOW_PX = 80;
const MAX_FOLLOW_UPS = 3;
/** From here the way to more messages shows. */
const LOW_MESSAGES = 5;

export function ChatPanel({
  hidden,
  chat,
  limits,
  points,
  sourcesLabel,
  sourcesOpen,
  noSources,
  making,
  ready,
  onShowResults,
  history,
  starters,
  files,
  onAttach,
  onNew,
  onToggleSources,
  onOpenItem,
  onOpenMemory,
  askable,
  onAskCourse,
}: {
  /** While a diagram is open over it: the draft stays. */
  hidden: boolean;
  chat: ReturnType<typeof useStudyChat>;
  limits: StudyLimits | null;
  /** Null while nothing is charged. */
  points: StudyPoints | null;
  /** «كل دوراتي», or how many sources are selected. */
  sourcesLabel: string;
  sourcesOpen: boolean;
  /** Everything was cleared: nothing can be asked until a source is chosen. */
  noSources: boolean;
  /** Items being made now. */
  making: readonly StudyArtifact[];
  /** Finished during this visit and not opened yet. */
  ready: readonly StudyArtifact[];
  /** Shows «نتائجي» in the tools panel. */
  onShowResults: () => void;
  history: ReactNode;
  starters: string[];
  /** The student's files and upload limits; undefined while loading. */
  files: StudyFiles | undefined;
  /** A file uploaded from the chat: it joins this conversation's sources. */
  onAttach: (file: StudyFile) => void;
  onNew: () => void;
  onToggleSources: () => void;
  onOpenItem: (id: string) => void;
  onOpenMemory: () => void;
  /** The student's courses that are not a source of this conversation yet. */
  askable: ReadonlySet<string>;
  /** Adds a course to this conversation's sources. */
  onAskCourse: (courseId: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const following = useRef(true);
  const picker = useRef<HTMLInputElement>(null);
  /** Files attached since the last message, shown over the box until it is sent. */
  const [attached, setAttached] = useState<string[]>([]);
  const attach = useFileUploads(files?.limits, (file) => {
    setAttached((list) => [...list.filter((id) => id !== file.file_id), file.file_id]);
    onAttach(file);
  });
  const attachedFiles = attached.flatMap((id) => files?.files.find((file) => file.file_id === id) ?? []);
  const attachBlocked = attach.blocked && attach.blocked !== "loading" && files ? uploadError(attach.blocked, files.limits) : null;
  const { messages, live, pending, busy, running, conversation } = chat;
  const blockedBy = messageBlock(limits, points);
  const exhausted = blockedBy !== null;
  const blank = !conversation && !chat.loading && !pending && !chat.loadError;
  const blocked = exhausted || noSources;
  const last = messages.at(-1);
  const firstKept = summarizedFrom(messages);
  const followUps = !busy && !blocked && last?.answer ? (last.answer as StudyAnswer).follow_ups.slice(0, MAX_FOLLOW_UPS) : [];

  useEffect(() => {
    const box = log.current;
    // The welcome text starts at its title, even where it does not fit.
    if (box && blank) box.scrollTo({ top: 0 });
    else if (box && following.current) box.scrollTo({ top: box.scrollHeight });
  }, [messages, live, pending, blank, hidden]);

  // The box grows with the message, up to its max height.
  useEffect(() => {
    const box = input.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${box.scrollHeight}px`;
  }, [draft]);

  const tooLong = draft.trim().length > MAX_MESSAGE;

  const send = async (text: string) => {
    if (busy || blocked || text.trim().length > MAX_MESSAGE || !text.trim()) return;
    following.current = true;
    setDraft("");
    if (await chat.send(text)) setAttached([]);
    else setDraft((current) => current || text);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(draft);
  };

  return (
    <section aria-labelledby="study-chat-title" className={cn("min-h-0 flex-1 flex-col rounded-panel border border-line bg-surface", hidden ? "hidden" : "flex")}>
      <header className="flex items-center gap-1 border-b border-line p-2">
        <button
          type="button"
          id="study-sources-toggle"
          aria-expanded={sourcesOpen}
          aria-controls="study-sources"
          onClick={onToggleSources}
          className={cn(
            "hidden min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-ctl border-0 px-3 font-[inherit] text-sm font-semibold text-fg hover:bg-(--fill-soft) lg:inline-flex",
            sourcesOpen ? "bg-(--fill-soft)" : "bg-transparent",
          )}
        >
          <BookOpen aria-hidden="true" className="size-4 text-fg-muted" />
          {sourcesLabel}
          {/* Toward the sidebar's edge when it is open (fold it away), away from it when closed (bring it out). */}
          {sourcesOpen ? (
            <ChevronsLeft aria-hidden="true" className="size-4 text-fg-muted rtl:-scale-x-100" />
          ) : (
            <ChevronsRight aria-hidden="true" className="size-4 text-fg-muted rtl:-scale-x-100" />
          )}
        </button>
        <span aria-hidden="true" className="hidden h-6 w-px bg-line lg:block" />
        <h2 id="study-chat-title" title={conversation?.title ?? undefined} className="m-0 min-w-0 flex-1 truncate px-2 text-sm font-bold">
          {conversation ? <BidiText text={conversation.title || messages[0]?.question || "محادثة"} /> : "محادثة جديدة"}
        </h2>
        {blank ? null : (
          <button type="button" aria-label="محادثة جديدة" title="محادثة جديدة" onClick={onNew} className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0">
            <MessageSquarePlus aria-hidden="true" className="size-5" />
          </button>
        )}
        {history}
      </header>

      <div
        ref={log}
        role="log"
        aria-live="polite"
        aria-busy={busy}
        aria-labelledby="study-chat-title"
        tabIndex={0}
        onScroll={(event) => {
          const box = event.currentTarget;
          following.current = box.scrollHeight - box.scrollTop - box.clientHeight < FOLLOW_PX;
        }}
        className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain p-4 outline-none focus-visible:outline-2 focus-visible:outline-focus md:p-5"
      >
        {chat.loading ? <AnswerSkeleton /> : null}
        {chat.loadError ? (
          <div className="flex flex-col items-start gap-3 text-sm">
            <p className="m-0">تعذّر فتح هذه المحادثة. قد تكون محذوفة.</p>
            <Button variant="soft" size="sm" onClick={onNew}>
              ابدأ محادثة جديدة
            </Button>
          </div>
        ) : null}
        {blank ? <Welcome starters={starters} disabled={blocked} onPick={(text) => void send(text)} /> : null}
        {messages.map((message, index) => (
          <div key={message.run_id} className="flex flex-col gap-4">
          {message.run_id === firstKept && index > 0 ? <SummarizedMarker /> : null}
          <Exchange
            message={message}
            live={live?.runId === message.run_id ? live : null}
            last={index === messages.length - 1 && !busy && !blocked}
            onSend={(text) => void send(text)}
            onReconnect={chat.reconnect}
            onOpenItem={onOpenItem}
            onOpenMemory={onOpenMemory}
            askable={askable}
            onAskCourse={(courseId) => {
              onAskCourse(courseId);
              input.current?.focus();
            }}
          />
          </div>
        ))}
        {pending ? (
          <div className="flex flex-col gap-4">
            <Question text={pending} />
            <Working steps={[]} />
          </div>
        ) : null}
      </div>

      <form onSubmit={submit} className="flex flex-col gap-2 border-t border-line p-3">
        {ready.slice(0, 2).map((item) => (
          <div key={item.artifact_id} role="status" className="flex min-w-0 items-center gap-3 rounded-ctl border border-accent bg-(--fill-soft) py-1.5 ps-3 pe-1.5 text-sm leading-5">
            <ArtifactIcon kind={item.kind} />
            <span className="min-w-0 flex-1">
              <span className="font-bold">جاهز: </span>
              {artifactKindLabel(item.kind)} «<BidiText text={item.title} />»
            </span>
            <Button size="sm" onClick={() => onOpenItem(item.artifact_id)} className="shrink-0">
              افتح
            </Button>
          </div>
        ))}
        {making.map((item) => (
          <p key={item.artifact_id} className="m-0 flex min-w-0 items-center gap-2 text-[13px] leading-5 text-fg-muted">
            <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin" />
            <span className="min-w-0 flex-1">
              نجهّز «<BidiText text={item.title} />». {artifactProgressText(item)}
            </span>
            <button type="button" onClick={onShowResults} className="min-h-8 shrink-0 cursor-pointer border-0 bg-transparent px-1 font-[inherit] font-semibold text-fg underline underline-offset-4">
              في نتائجي
            </button>
          </p>
        ))}
        <Chips items={followUps} onPick={(text) => void send(text)} label="أسئلة متابعة" compact />
        <Attachments
          uploads={attach.uploads}
          files={attachedFiles}
          onRetry={attach.retry}
          onDismiss={attach.dismiss}
          onHide={(id) => setAttached((list) => list.filter((other) => other !== id))}
        />
        {chat.error && !exhausted ? (
          <p role="alert" className="m-0 text-sm text-danger">
            {chat.error}
          </p>
        ) : null}
        {exhausted && !running ? (
          blockedBy === "points" && points ? <PointsUsedUp points={points} /> : limits ? <LimitReached limits={limits} points={points} /> : null
        ) : noSources && !running ? (
          <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-ctl bg-(--fill-soft) p-3 text-sm leading-6">
            <p className="m-0">لم تحدد أي مصدر. اختر دورة أو درسًا أو ملفًا لأجيبك منه.</p>
            <Button size="sm" onClick={() => (sourcesOpen ? undefined : onToggleSources())} className={cn(sourcesOpen && "lg:hidden")}>
              اختر المصادر
            </Button>
          </div>
        ) : (
          <div className="flex items-end gap-2">
            <input
              ref={picker}
              type="file"
              multiple
              accept={attach.accept.join(",")}
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(event) => {
                attach.uploadAll(event.target.files);
                event.target.value = "";
              }}
            />
            <Button
              variant="bare"
              disabled={attach.blocked !== null}
              onClick={() => picker.current?.click()}
              aria-label="إرفاق ملف"
              title={attachBlocked ?? "إرفاق ملف: PDF أو Word أو PowerPoint أو نص"}
              className="ma-btn--icon size-12 min-h-12 shrink-0"
            >
              <Paperclip aria-hidden="true" className="size-5" />
            </Button>
            <label htmlFor="study-input" className="sr-only">
              سؤالك لماستري الذكي
            </label>
            <textarea
              ref={input}
              id="study-input"
              dir="auto"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void send(draft);
                }
              }}
              aria-invalid={tooLong || undefined}
              aria-describedby={draft.length > LONG_MESSAGE ? "study-input-length" : undefined}
              rows={1}
              placeholder="اسأل عن أي شيء في محاضراتك"
              className="ma-input max-h-40 min-h-12 flex-1 resize-none py-3 text-base leading-6 md:text-sm"
            />
            {running ? (
              <Button variant="secondary" onClick={() => void chat.stop()} disabled={chat.stopping} aria-label="إيقاف الإجابة" className="ma-btn--icon shrink-0">
                {chat.stopping ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Square aria-hidden="true" className="size-4" />}
              </Button>
            ) : (
              <Button type="submit" disabled={busy || tooLong || !draft.trim()} aria-label="إرسال" className="ma-btn--icon shrink-0">
                {pending ? (
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                ) : (
                  <SendHorizontal aria-hidden="true" className="size-4 rtl:-scale-x-100" />
                )}
              </Button>
            )}
          </div>
        )}
        {draft.length > LONG_MESSAGE && !blocked ? (
          <p id="study-input-length" role="status" className={cn("m-0 px-1 text-[13px] leading-5 tabular-nums", tooLong ? "text-danger" : "text-fg-muted")}>
            {tooLong ? `رسالتك أطول من الحد بـ ${formatNumber(draft.trim().length - MAX_MESSAGE)} حرفًا. اختصرها أو أرسلها على رسالتين.` : `${formatNumber(draft.trim().length)} من ${formatNumber(MAX_MESSAGE)} حرف`}
          </p>
        ) : null}
        {points ? (
          <div className="flex flex-wrap items-center gap-x-3 text-[13px] leading-5 text-fg-muted tabular-nums">
            <PointsButton points={points} />
            {limits && !exhausted && points.purchased <= 0 && limits.messages_left <= LOW_MESSAGES ? `بقي ${formatNumber(limits.messages_left)} من ${formatNumber(limits.messages_limit)} لليوم` : null}
            {points.low && !points.plan && !exhausted ? (
              <AppLink href={routes.subscriptions} className="font-semibold text-fg underline underline-offset-4">
                اشترك لنقاط أكثر
              </AppLink>
            ) : null}
          </div>
        ) : limits && !blocked ? (
          <p className="m-0 flex flex-wrap items-center gap-x-2 px-1 text-[13px] leading-5 text-fg-muted tabular-nums">
            {limits.messages_left === limits.messages_limit
              ? `${formatCount(limits.messages_limit, MESSAGE_FORMS)} لليوم`
              : `بقي ${formatNumber(limits.messages_left)} من ${formatNumber(limits.messages_limit)} لليوم`}
            {limits.plan || limits.messages_left > LOW_MESSAGES ? null : (
              <AppLink href={routes.subscriptions} className="font-semibold text-fg underline underline-offset-4">
                اشترك لرسائل أكثر
              </AppLink>
            )}
          </p>
        ) : null}
      </form>
    </section>
  );
}

function Welcome({ starters, disabled, onPick }: { starters: string[]; disabled: boolean; onPick: (text: string) => void }) {
  return (
    <div className="m-auto flex w-full max-w-xl flex-col items-start gap-4 py-4">
      <AdvisorAgent mood="idle" variant="compact" className="size-14" />
      <div className="flex flex-col gap-1">
        <p className="m-0 text-xl font-bold">ماذا تريد أن تفهم اليوم؟</p>
        <p className="m-0 text-sm leading-7 text-fg-muted">أجيبك مما قيل في محاضراتك فقط، ومع كل إجابة الدرس والدقيقة التي جاءت منها.</p>
      </div>
      <Chips items={starters} disabled={disabled} onPick={onPick} label="أسئلة للبداية" />
    </div>
  );
}

/** `compact`: one line to slide along on a phone, so the chat keeps its room. */
function Chips({ items, disabled = false, compact = false, onPick, label }: { items: string[]; disabled?: boolean; compact?: boolean; onPick: (text: string) => void; label: string }) {
  if (items.length === 0) return null;
  return (
    <ScrollArrows className={compact ? "-mx-3 md:mx-0" : undefined}>
    <ul aria-label={label} className={cn("m-0 flex list-none gap-2 p-0", compact ? "overflow-x-auto px-3 md:flex-wrap md:overflow-visible md:px-0" : "flex-wrap")}>
      {items.map((item) => (
        <li key={item} className={compact ? "max-w-72 shrink-0 md:max-w-full md:shrink" : "max-w-full"}>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onPick(item)}
            className={cn(
              "h-full min-h-11 cursor-pointer rounded-ctl border border-line bg-transparent px-3 text-start font-[inherit] text-fg hover:border-fg disabled:cursor-default disabled:opacity-50",
              compact ? "py-1.5 text-[13px] leading-5" : "py-2 text-sm leading-6",
            )}
          >
            <BidiText text={item} />
          </button>
        </li>
      ))}
    </ul>
    </ScrollArrows>
  );
}

function Question({ text }: { text: string }) {
  return (
    <div className="max-w-[85%] self-start rounded-panel bg-(--fill-soft) px-4 py-2.5 text-sm leading-7 break-words whitespace-pre-wrap text-fg">
      <span className="sr-only">سؤالك: </span>
      <BidiText text={text} />
    </div>
  );
}

function Exchange({
  message,
  live,
  last,
  onSend,
  onReconnect,
  onOpenItem,
  onOpenMemory,
  askable,
  onAskCourse,
}: {
  message: StudyMessage;
  live: LiveTurn | null;
  /** The newest exchange, when the student can write: retry shows here only. */
  last: boolean;
  onSend: (text: string) => void;
  onReconnect: () => void;
  onOpenItem: (id: string) => void;
  onOpenMemory: () => void;
  /** The student's courses that are not a source of this conversation yet. */
  askable: ReadonlySet<string>;
  /** Adds a course to this conversation's sources. */
  onAskCourse: (courseId: string) => void;
}) {
  const answer = message.answer as StudyAnswer | null;
  const failed = message.status === "failed" || message.status === "cancelled";
  return (
    <div className="flex flex-col gap-4">
      <Question text={message.question} />
      {answer ? (
        <StudyAnswerView answer={answer} runId={message.run_id} onOpenItem={onOpenItem} onOpenMemory={onOpenMemory} askable={askable} onAskCourse={onAskCourse} />
      ) : failed ? (
        <div className="flex flex-wrap items-center gap-3 text-sm text-fg-muted">
          <p className="m-0">{turnErrorText(message.error_code)}</p>
          {last && message.error_code !== "no_courses" ? (
            <Button variant="soft" size="sm" onClick={() => onSend(message.question)} className="gap-2">
              <RotateCcw aria-hidden="true" className="size-4" />
              اسأل مجددًا
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          {live?.text ? <StudyMarkdown text={live.text} preview /> : null}
          {live?.lost ? (
            <div role="status" className="flex flex-wrap items-center gap-3 text-sm text-fg-muted">
              <p className="m-0">انقطع الاتصال. الإجابة تكتمل لدينا ولن تضيع.</p>
              <Button variant="soft" size="sm" onClick={onReconnect} className="gap-2">
                <Wifi aria-hidden="true" className="size-4" />
                أعد الاتصال
              </Button>
            </div>
          ) : (
            <Working steps={live?.steps ?? []} writing={Boolean(live?.text)} />
          )}
        </>
      )}
    </div>
  );
}

/** The run_id of the first message the assistant still reads word for word, when the earlier ones were summarised. */
function summarizedFrom(messages: StudyMessage[]): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const context = (messages[index].answer as StudyAnswer | null)?.context;
    if (context?.summarized) return context.first_kept;
  }
  return null;
}

/** What the agent is doing now, over the shape of the answer to come. */
function Working({ steps, writing = false }: { steps: string[]; writing?: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 flex items-center gap-2 text-sm text-fg-muted">
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        {writing ? "يكتب الإجابة…" : (steps.at(-1) ?? "يفكّر…")}
      </p>
      {writing ? null : <AnswerSkeleton />}
    </div>
  );
}

function AnswerSkeleton() {
  return (
    <div aria-hidden="true" className="flex max-w-xl flex-col gap-2.5">
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-11/12" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}

const FILE_STATE: Record<StudyFile["status"], string> = {
  uploading: "يُرفع…",
  processing: "يُجهَّز للقراءة…",
  ready: "جاهز",
  unrelated: "ليس عن دوراتك، فلن يُجاب منه",
  failed: "تعذّرت قراءته",
};

/** What was attached from the chat: uploads in flight or refused, then the saved files and how far their reading got. */
function Attachments({
  uploads,
  files,
  onRetry,
  onDismiss,
  onHide,
}: {
  uploads: Upload[];
  files: StudyFile[];
  onRetry: (upload: Upload) => (() => void) | null;
  onDismiss: (upload: Upload) => void;
  onHide: (fileId: string) => void;
}) {
  if (uploads.length + files.length === 0) return null;
  return (
    <ul aria-label="الملفات المرفقة" className="m-0 flex list-none flex-wrap gap-2 p-0">
      {uploads.map((item) => {
        const retry = onRetry(item);
        return (
          <li key={item.key} className="flex max-w-full min-w-0 items-center gap-2 rounded-ctl border border-line py-1 ps-2.5 pe-1 text-[13px] leading-5">
            {item.error ? <FileText aria-hidden="true" className="size-4 shrink-0 text-danger" /> : <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin text-fg-muted" />}
            <BidiText text={item.name} className="max-w-48 truncate" />
            {item.error ? (
              <span role="alert" className="min-w-0 text-danger">
                {item.error}
                {retry ? (
                  <>
                    {" "}
                    <button type="button" onClick={retry} className="cursor-pointer border-0 bg-transparent p-0 font-[inherit] font-semibold text-fg underline underline-offset-4">
                      حاول مجددًا
                    </button>
                  </>
                ) : null}
              </span>
            ) : (
              <span className="text-fg-muted tabular-nums">{formatNumber(Math.round(item.share * 100))}٪</span>
            )}
            {item.error ? (
              <button type="button" onClick={() => onDismiss(item)} aria-label={`إلغاء: ${item.name}`} className="ma-btn ma-btn--bare ma-btn--icon size-8 min-h-8 shrink-0">
                <X aria-hidden="true" className="size-3.5 text-fg-muted" />
              </button>
            ) : null}
          </li>
        );
      })}
      {files.map((file) => (
        <li key={file.file_id} className="flex max-w-full min-w-0 items-center gap-2 rounded-ctl border border-line py-1 ps-2.5 pe-1 text-[13px] leading-5">
          {file.status === "processing" || file.status === "uploading" ? (
            <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin text-fg-muted" />
          ) : (
            <FileText aria-hidden="true" className={cn("size-4 shrink-0", file.status === "ready" ? "text-fg-muted" : "text-danger")} />
          )}
          <BidiText text={file.name} className="max-w-48 truncate" />
          <span className={file.status === "failed" || file.status === "unrelated" ? "text-danger" : "text-fg-muted"}>{FILE_STATE[file.status]}</span>
          <button type="button" onClick={() => onHide(file.file_id)} aria-label={`إخفاء: ${file.name}`} className="ma-btn ma-btn--bare ma-btn--icon size-8 min-h-8 shrink-0">
            <X aria-hidden="true" className="size-3.5 text-fg-muted" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function LimitReached({ limits, points }: { limits: StudyLimits; points: StudyPoints | null }) {
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-ctl bg-(--fill-soft) p-3 text-sm leading-6">
      <p className="m-0">
        استخدمت رسائل اليوم كلها ({formatNumber(limits.messages_limit)}). تتجدد الساعة {formatTimeOfDay(new Date(limits.resets_at))}.
      </p>
      {/* Bought points go on past the day's count. */}
      {points ? <MorePoints points={points} /> : limits.plan ? null : (
        <ButtonLink href={routes.subscriptions} size="sm">
          اشترك لرسائل أكثر
        </ButtonLink>
      )}
    </div>
  );
}
