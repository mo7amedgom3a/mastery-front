"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Brain, CheckCircle2, CircleAlert, FileText, Loader2, MessageSquare, RotateCcw, Send, Sparkles, Square, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import type { Route } from "next";

import { textDir } from "@/components/content/bidi";
import { SummarizedMarker } from "@/components/content/summarized-marker";
import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { AdvisorMarkdown } from "@/features/advisor/components/advisor-markdown";
import { expertChangeKeys } from "@/lib/api/expert-changes";
import { expertWorkspaceKeys, expertWorkspaceQueries } from "@/lib/api/expert-workspace";
import { cn } from "@/lib/cn";

import { ExpertMemoryView } from "./memory-view";
import { copilotErrorText, useExpertCopilot, type CopilotMessage } from "./store";
import type { ChangedDraft, CopilotPage } from "./stream";

export const COPILOT_PANEL_ID = "expert-copilot";
const MAX_CHARS = 4000;

const STARTERS: Record<CopilotPage | "default", string[]> = {
  default: ["اقترح ثلاث أفكار لمقالات تناسب تخصصي", "حسّن العنوان المختصر في ملفي الشخصي", "ما المنتجات التي أقدمها؟"],
  profile: ["حسّن العنوان والتخصص في ملفي", "اكتب مجالات خبرتي بصياغة أوضح", "ما الذي ينقص ملفي الشخصي؟"],
  page: ["اكتب صفحة تعريفية عني من ملفي ومنتجاتي", "أضف قسمًا عن طريقة عملي مع العملاء", "اختصر الصفحة وحسّن عناوينها"],
  blog: ["اكتب مسودة مقال عن هذا الموضوع", "حسّن المقدمة والخاتمة", "اقترح عنوان SEO ووصفًا"],
  blog_list: ["اقترح ثلاث أفكار لمقالات جديدة", "اكتب مقالًا يعرّف بإحدى دوراتي", "أي مقالاتي يحتاج تحديثًا؟"],
  consultation_page: ["اكتب صفحة هذه الاستشارة من ملفي", "أضف أسئلة شائعة عن الجلسة", "حسّن العنوان والوصف المختصر"],
  products: ["اكتب منشورًا يعرّف بإحدى دوراتي", "لخّص أداء منتجاتي", "اقترح مقالًا يدعم استشاراتي"],
};

const TARGET_LABEL: Record<ChangedDraft["target_type"], string> = {
  profile: "الملف الشخصي",
  page_document: "صفحتي",
  blog_post: "مقال",
  product_page: "صفحة استشارة",
};

function draftHref(item: ChangedDraft): Route {
  if (item.target_type === "profile") return routes.expertStudioProfile as Route;
  if (item.target_type === "page_document") return routes.expertStudioPage as Route;
  if (item.target_type === "product_page") return (item.target_id ? routes.expertStudioConsultation(item.target_id) : routes.expertConsultationPages) as Route;
  return (item.target_id ? routes.expertStudioBlog(item.target_id) : `${routes.expertStudioBlogNew}?draft=${item.change_request_id}`) as Route;
}

/** The expert's writing assistant: slides in beside the dashboard; everything it writes is a draft. */
export function ExpertCopilotPanel() {
  const open = useExpertCopilot((s) => s.open);
  const messages = useExpertCopilot((s) => s.messages);
  const busy = useExpertCopilot((s) => s.busy);
  const seed = useExpertCopilot((s) => s.seed);
  const page = useExpertCopilot((s) => s.context.page);
  const changedTick = useExpertCopilot((s) => s.changedTick);
  const restoring = useExpertCopilot((s) => s.restoring);
  const conversationId = useExpertCopilot((s) => s.conversationId);
  const { setOpen, send, stop, reset, clearSeed, restore } = useExpertCopilot.getState();
  const [view, setView] = useState<"chat" | "memory">("chat");
  const queryClient = useQueryClient();
  const status = useQuery({ ...expertWorkspaceQueries.agentStatus(), enabled: open });
  const [draft, setDraft] = useState("");
  const [seenSeed, setSeenSeed] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // An editor opened the panel with a starter prompt: put it in the composer.
  if (seed && seed !== seenSeed) {
    setSeenSeed(seed);
    setDraft(seed);
  }

  // The saved conversation comes back when the panel opens on an empty chat.
  useEffect(() => {
    if (open) void restore();
  }, [open, restore]);

  useEffect(() => {
    if (!open) return;
    if (seed) clearSeed();
    inputRef.current?.focus();
  }, [open, seed, clearSeed]);

  // The assistant saved a draft: editors, lists and the request queue reload.
  useEffect(() => {
    if (!changedTick) return;
    void queryClient.invalidateQueries({ queryKey: expertChangeKeys.all });
    void queryClient.invalidateQueries({ queryKey: expertWorkspaceKeys.posts() });
  }, [changedTick, queryClient]);

  const last = messages.at(-1);
  const lastLength = last?.role === "assistant" ? last.steps.length + last.text.length : 0;
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length, lastLength]);

  useEffect(() => {
    if (!busy && messages.length) void queryClient.invalidateQueries({ queryKey: expertWorkspaceKeys.agentStatus() });
  }, [busy, messages.length, queryClient]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  const remaining = status.data ? Math.max(0, status.data.daily_turns - status.data.turns_today) : null;
  const disabled = status.data ? !status.data.enabled || remaining === 0 : false;

  const submit = (text: string) => {
    if (!text.trim() || busy || disabled) return;
    setDraft("");
    setView("chat");
    void send(text);
  };
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit(draft);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit(draft);
    }
  };

  if (!open) return null;
  return (
    <aside
      id={COPILOT_PANEL_ID}
      aria-label="مساعد الكتابة"
      className="fixed inset-y-0 end-0 z-50 flex w-full flex-col border-s border-line bg-surface shadow-2xl sm:w-[420px]"
    >
      <header className="flex items-center gap-2 border-b border-line px-4 py-3">
        <span className="grid size-9 place-items-center rounded-full bg-accent/10 text-accent">
          <Sparkles aria-hidden="true" className="size-4.5 fill-none" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="m-0 font-bold text-fg">مساعد الكتابة</p>
          <p className="m-0 text-xs text-fg-muted">
            يحفظ مسودات فقط، وأنت من يرسلها للمراجعة.
            {remaining != null ? <span className="ms-1 whitespace-nowrap">(متبقٍ اليوم: {remaining})</span> : null}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setView(view === "memory" ? "chat" : "memory")}
          aria-pressed={view === "memory"}
          aria-label={view === "memory" ? "العودة للمحادثة" : "ما يتذكره المساعد عنك"}
          title={view === "memory" ? "العودة للمحادثة" : "ما يتذكره المساعد عنك"}
          className={cn("ma-btn ma-btn--bare ma-btn--icon size-10", view === "memory" && "text-accent")}
        >
          {view === "memory" ? <MessageSquare aria-hidden="true" className="size-4.5 fill-none" /> : <Brain aria-hidden="true" className="size-4.5 fill-none" />}
        </button>
        {messages.length || conversationId ? (
          <button type="button" onClick={() => { reset(); setView("chat"); }} aria-label="محادثة جديدة" title="محادثة جديدة" className="ma-btn ma-btn--bare ma-btn--icon size-10">
            <RotateCcw aria-hidden="true" className="size-4.5 fill-none" />
          </button>
        ) : null}
        <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق المساعد" className="ma-btn ma-btn--bare ma-btn--icon size-10">
          <X aria-hidden="true" className="size-5 fill-none" />
        </button>
      </header>

      <div ref={listRef} className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4" aria-live="polite">
        {view === "memory" ? (
          <div className="flex flex-col gap-3">
            <p className="m-0 font-bold text-fg">ما يتذكره المساعد عنك</p>
            <ExpertMemoryView />
          </div>
        ) : restoring && messages.length === 0 ? (
          <p className="m-0 flex items-center gap-2 text-sm text-fg-muted">
            <Loader2 aria-hidden="true" className="size-4 animate-spin fill-none" /> جارٍ تحميل محادثتك…
          </p>
        ) : messages.length === 0 ? (
          <div className="flex flex-col gap-3">
            <p className="m-0 text-sm leading-7 text-fg-muted">
              أستطيع كتابة مقال جديد، تحسين ملفك أو صفحتك، واقتراح عناوين SEO. أقرأ محتواك أولًا ولا أنشر شيئًا: كل ما أكتبه مسودة تراجعها
              ثم ترسلها لفريق ماستري.
            </p>
            <div className="flex flex-col gap-2">
              {STARTERS[page ?? "default"].map((starter) => (
                <button
                  key={starter}
                  type="button"
                  disabled={busy || disabled}
                  onClick={() => submit(starter)}
                  className="rounded-ctl border border-line bg-surface-alt px-3 py-2 text-start text-sm text-fg hover:border-accent disabled:opacity-60"
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message) => (
            <div key={message.id} className="contents">
              {message.role === "user" && message.summarized ? <SummarizedMarker /> : null}
              <Message message={message} onPick={submit} canPick={!busy && !disabled} />
            </div>
          ))
        )}
      </div>

      <form onSubmit={onSubmit} className="border-t border-line p-3">
        {status.data && !status.data.enabled ? (
          <p className="m-0 mb-2 text-xs text-danger">المساعد متوقف حاليًا.</p>
        ) : remaining === 0 ? (
          <p className="m-0 mb-2 text-xs text-danger">{copilotErrorText("daily_limit")}</p>
        ) : null}
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value.slice(0, MAX_CHARS))}
            onKeyDown={onKeyDown}
            rows={2}
            dir={draft ? textDir(draft) : "rtl"}
            placeholder="اطلب من المساعد… (Enter للإرسال)"
            aria-label="رسالتك للمساعد"
            disabled={disabled}
            className="ma-input max-h-40 min-h-11 flex-1 resize-none text-sm"
          />
          {busy ? (
            <button type="button" onClick={stop} aria-label="إيقاف" className="ma-btn ma-btn--secondary ma-btn--icon size-11">
              <Square aria-hidden="true" className="size-4" />
            </button>
          ) : (
            <button type="submit" disabled={!draft.trim() || disabled} aria-label="إرسال" className="ma-btn ma-btn--primary ma-btn--icon size-11">
              <Send aria-hidden="true" className="size-4.5 fill-none rtl:-scale-x-100" />
            </button>
          )}
        </div>
      </form>
    </aside>
  );
}

function Message({ message, onPick, canPick }: { message: CopilotMessage; onPick: (text: string) => void; canPick: boolean }) {
  if (message.role === "user") {
    return (
      <div className="ms-8 self-end rounded-ctl bg-accent/10 px-3 py-2 text-sm leading-7 text-fg" dir={textDir(message.text)}>
        {message.text}
      </div>
    );
  }
  const working = !message.done;
  return (
    <div className="flex flex-col gap-2">
      {message.steps.length ? (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {message.steps.map((step) => (
            <li key={step.id} className="flex items-center gap-2 text-xs text-fg-muted">
              {step.ok == null ? (
                <Loader2 aria-hidden="true" className="size-3.5 animate-spin fill-none" />
              ) : step.ok ? (
                <CheckCircle2 aria-hidden="true" className="size-3.5 fill-none text-success" />
              ) : (
                <CircleAlert aria-hidden="true" className="size-3.5 fill-none text-danger" />
              )}
              <span>{step.label}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {working && !message.text ? (
        <p className="m-0 flex items-center gap-2 text-sm text-fg-muted">
          <Loader2 aria-hidden="true" className="size-4 animate-spin fill-none" /> يفكّر…
        </p>
      ) : null}
      {message.error ? (
        <p role="alert" className="m-0 rounded-ctl bg-danger/10 px-3 py-2 text-sm text-danger">
          {copilotErrorText(message.error)}
        </p>
      ) : null}
      {message.text ? <AdvisorMarkdown source={message.text} dir={textDir(message.text)} /> : null}
      {message.changed.length ? (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {message.changed.map((item) => (
            <li key={item.change_request_id}>
              <AppLink
                href={draftHref(item)}
                className="flex items-center gap-2 rounded-ctl border border-line bg-surface-alt px-3 py-2 text-xs text-fg no-underline hover:border-accent"
              >
                <FileText aria-hidden="true" className="size-4 shrink-0 fill-none text-accent" />
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-semibold">مسودة {TARGET_LABEL[item.target_type]}:</span> {item.title}
                </span>
                <span className="shrink-0 text-accent">فتح</span>
              </AppLink>
            </li>
          ))}
        </ul>
      ) : null}
      {message.question?.options.length || message.suggestions.length ? (
        <div className="flex flex-wrap gap-1.5">
          {[...(message.question?.options ?? []), ...message.suggestions].map((option) => (
            <button
              key={option}
              type="button"
              disabled={!canPick}
              onClick={() => onPick(option)}
              className={cn("rounded-full border border-line px-3 py-1 text-xs text-fg hover:border-accent disabled:opacity-60")}
            >
              {option}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
