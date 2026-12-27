"use client";

import { clsx as cn } from "clsx";
import { CircleHelp, Headset, Maximize2, Minimize2, RotateCcw, Send, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";

import { BidiText, textDir } from "@/components/content/bidi";
import { apiFetch } from "@/lib/api/client";
import { useAuthStore } from "@/lib/auth/store";

import { advisorCopy } from "../content/copy";
import { supportCopy } from "../content/support-copy";
import { ADVISOR_INPUT_ID, ADVISOR_LAUNCHER_ID, ADVISOR_PANEL_ID, focusAdvisorInput } from "../model/ids";
import { FIELD_QUESTION_START, sameProduct } from "../model/product-focus";
import { typedSubject, useAdvisorStore, type AdvisorTab } from "../model/store";
import type { AdvisorQuestionGroup, AdvisorSuggestion } from "../model/types";
import { AdvisorAgent } from "./advisor-agent";
import { AdvisorLoginDialog } from "./advisor-login-dialog";
import { AdvisorMessage } from "./advisor-message";
import { AdvisorSupport } from "./advisor-support";
import { CommonQuestions } from "./common-questions";
import { ProductQuestions } from "./product-questions";

const MAX_QUESTION_CHARS = 1000;

/** The chat: greeting, suggested questions, the conversation and the composer. */
export function AdvisorPanel() {
  const expanded = useAdvisorStore((state) => state.expanded);
  const tab = useAdvisorStore((state) => state.tab);
  const messages = useAdvisorStore((state) => state.messages);
  const busy = useAdvisorStore((state) => state.busy);
  const mood = useAdvisorStore((state) => state.mood);
  const suggestions = useAdvisorStore((state) => state.suggestions);
  const questionGroups = useAdvisorStore((state) => state.questionGroups);
  const [questionsOpen, setQuestionsOpen] = useState(false);
  const pendingQuestion = useAdvisorStore((state) => state.pendingQuestion);
  const loginOpen = useAdvisorStore((state) => state.loginOpen);
  const focus = useAdvisorStore((state) => state.focus);
  const pageProduct = useAdvisorStore((state) => state.pageProduct);
  const subject = useAdvisorStore(typedSubject);
  const guest = useAuthStore((state) => state.status === "unauthenticated");
  const draft = useAdvisorStore((state) => state.draft);
  const { setDraft, setFocus, askGenerally, setOpen, setTab, toggleExpanded, setSuggestions, ask, startNewChat, openLogin } = useAdvisorStore.getState();
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (suggestions.length) return;
    const controller = new AbortController();
    apiFetch<{ items: AdvisorSuggestion[]; groups?: AdvisorQuestionGroup[] }>("/api/v1/advisor/suggestions", {
      sameOrigin: true,
      query: { locale: "ar" },
      signal: controller.signal,
    })
      .then((data) => setSuggestions(data.items ?? [], data.groups ?? []))
      .catch(() => undefined);
    return () => controller.abort();
  }, [suggestions.length, setSuggestions]);

  useEffect(() => {
    focusAdvisorInput();
  }, []);

  // Follow the answer as it streams in.
  const lastText = messages.at(-1)?.role === "assistant" ? messages.at(-1)?.text : undefined;
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length, lastText, subject]);

  // The chat's subject was just chosen, or the visitor opened another product's page: offer its questions.
  const fresh = messages.length === 0 || messages.at(-1)?.role === "focus" || !sameProduct(subject, focus);
  // The visitor went back to general questions on this product's page: one tap returns to it.
  const otherProduct = pageProduct && !sameProduct(pageProduct, subject) ? pageProduct : null;
  const question = draft.trim();
  const unfinished = !question || question === FIELD_QUESTION_START.trim();

  const close = () => {
    setOpen(false);
    document.getElementById(ADVISOR_LAUNCHER_ID)?.focus();
  };

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (unfinished || busy) return;
    setDraft("");
    // "Tell me about the program" is about the page on screen, whatever the chat was about before.
    setFocus(subject);
    void ask(question);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <section
      id={ADVISOR_PANEL_ID}
      role="dialog"
      aria-modal="false"
      aria-labelledby="ma-advisor-title"
      className={cn("ma-advisor-panel", expanded && "is-expanded")}
      onKeyDown={(event) => {
        // The login dialog handles its own Escape.
        if (event.key === "Escape" && !loginOpen) close();
      }}
    >
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <AdvisorAgent mood={mood} className="size-12 shrink-0" />
        <div className="min-w-0 flex-1">
          <h2 id="ma-advisor-title" className="m-0 truncate text-base leading-7 font-bold">
            {tab === "advisor" ? advisorCopy.name : supportCopy.title}
          </h2>
          <p className="m-0 truncate text-xs leading-5 text-fg-muted" aria-live="polite">
            {tab === "support" ? supportCopy.subtitle : busy ? advisorCopy.thinking : " "}
          </p>
        </div>
        {tab === "advisor" ? (
          <button type="button" onClick={startNewChat} aria-label={advisorCopy.newChat} title={advisorCopy.newChat} className="ma-btn ma-btn--bare ma-btn--icon size-11 shrink-0">
            <RotateCcw aria-hidden="true" className="size-5 fill-none" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={toggleExpanded}
          aria-label={expanded ? advisorCopy.shrink : advisorCopy.expand}
          title={expanded ? advisorCopy.shrink : advisorCopy.expand}
          className="ma-btn ma-btn--bare ma-btn--icon size-11 shrink-0 max-sm:hidden"
        >
          {expanded ? <Minimize2 aria-hidden="true" className="size-5 fill-none" /> : <Maximize2 aria-hidden="true" className="size-5 fill-none" />}
        </button>
        <button type="button" onClick={close} aria-label={advisorCopy.close} title={advisorCopy.close} className="ma-btn ma-btn--bare ma-btn--icon size-11 shrink-0">
          <X aria-hidden="true" className="size-5 fill-none" />
        </button>
      </header>

      <div role="tablist" aria-label="أدوات المساعدة" className="flex gap-1 border-b border-line px-2 py-1.5">
        <AdvisorTabButton tab="advisor" active={tab === "advisor"} onSelect={setTab} icon={<Sparkles aria-hidden="true" className="size-4" />}>
          {supportCopy.tabAdvisor}
        </AdvisorTabButton>
        <AdvisorTabButton tab="support" active={tab === "support"} onSelect={setTab} icon={<Headset aria-hidden="true" className="size-4" />}>
          {supportCopy.tabSupport}
        </AdvisorTabButton>
      </div>

      <div
        id="ma-advisor-tabpanel"
        role="tabpanel"
        aria-labelledby={`ma-advisor-tab-${tab}`}
        className="flex min-h-0 flex-1 flex-col"
      >
      {tab === "advisor" ? (
        <>
      {subject || otherProduct ? (
        <div className="flex flex-col gap-1 border-b border-line px-4 py-2 text-sm">
          {subject ? (
            <div className="flex items-center gap-2">
              <p className="m-0 min-w-0 flex-1 truncate leading-6" title={subject.title}>
                <span className="text-fg-muted">{advisorCopy.focusLabel}</span> <strong className="font-medium">{subject.title}</strong>
              </p>
              <button type="button" onClick={askGenerally} aria-label={advisorCopy.clearFocus} title={advisorCopy.clearFocus} className="ma-btn ma-btn--bare ma-btn--icon size-11 shrink-0">
                <X aria-hidden="true" className="size-4 fill-none" />
              </button>
            </div>
          ) : null}
          {subject && subject.type !== "subscription" && guest ? (
            <button type="button" onClick={() => openLogin("better_answers")} className="ma-link min-h-11 cursor-pointer border-0 bg-transparent p-0 text-start text-sm">
              {advisorCopy.betterAnswers}
            </button>
          ) : null}
          {otherProduct ? (
            <button type="button" onClick={() => setFocus(otherProduct)} className="ma-btn ma-btn--soft ma-btn--sm min-h-11 w-full justify-start text-start">
              <span className="truncate">
                {otherProduct.type === "subscription" ? advisorCopy.askPlans : advisorCopy.askPageProduct} {otherProduct.title}
              </span>
            </button>
          ) : null}
        </div>
      ) : null}
      <div ref={listRef} className="flex flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4" aria-live="polite">
        <AdvisorMessage message={{ id: "greeting", role: "assistant", text: subject && messages.length === 0 ? advisorCopy.productGreeting(subject.title) : advisorCopy.greeting, status: "done", question: "" }} expanded={expanded} />

        {messages.map((message) => (
          <AdvisorMessage key={message.id} message={message} expanded={expanded} />
        ))}

        {fresh && subject ? (
          <div className="flex flex-col gap-2 ps-11">
            <p className="m-0 text-sm font-medium text-fg-muted">{subject.type === "subscription" ? advisorCopy.plansSuggestionsTitle : advisorCopy.productSuggestionsTitle}</p>
            <ProductQuestions product={subject} />
          </div>
        ) : null}

        {fresh && !subject && questionGroups.length > 0 ? (
          <div className="flex flex-col gap-2 ps-11">
            <p className="m-0 text-sm font-medium text-fg-muted">{advisorCopy.suggestionsTitle}</p>
            <CommonQuestions groups={questionGroups} idPrefix="ma-advisor-faq" />
          </div>
        ) : null}

        {fresh && !subject && questionGroups.length === 0 && suggestions.length > 0 ? (
          <div className="flex flex-col gap-2 ps-11">
            <p className="m-0 text-sm font-medium text-fg-muted">{advisorCopy.suggestionsTitle}</p>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((item) => (
                <button
                  key={item.question}
                  type="button"
                  onClick={() => void ask(item.question, { suggested: true })}
                  disabled={busy}
                  className="ma-btn ma-btn--soft ma-btn--sm h-auto min-h-11 py-2 text-start text-sm leading-6 whitespace-normal"
                >
                  <BidiText text={item.question} />
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {pendingQuestion && !loginOpen ? (
          <div className="flex flex-col gap-2 self-end rounded-panel border border-line p-3 text-sm">
            <p className="m-0 leading-6 text-fg-muted">
              «<BidiText text={pendingQuestion} />»
            </p>
            <button type="button" onClick={() => openLogin()} className="ma-btn ma-btn--soft ma-btn--sm min-h-11">
              {advisorCopy.loginPending}
            </button>
          </div>
        ) : null}
      </div>

      {/* The common questions stay one tap away once the chat is under way or about a product. */}
      {questionGroups.length > 0 && !(fresh && !subject) ? (
        <div className="flex flex-col gap-2 border-t border-line px-3 pt-2">
          {questionsOpen ? (
            <div id="ma-advisor-faq-again" className="max-h-56 overflow-y-auto overscroll-contain">
              <CommonQuestions groups={questionGroups} idPrefix="ma-advisor-faq-more" onAsk={() => setQuestionsOpen(false)} />
            </div>
          ) : null}
          <button
            type="button"
            aria-expanded={questionsOpen}
            aria-controls={questionsOpen ? "ma-advisor-faq-again" : undefined}
            onClick={() => setQuestionsOpen((open) => !open)}
            className="ma-btn ma-btn--bare ma-btn--sm min-h-11 self-start gap-1.5 text-sm text-fg-muted"
          >
            <CircleHelp aria-hidden="true" className="size-4 fill-none" />
            {questionsOpen ? advisorCopy.hideSuggestions : advisorCopy.suggestionsTitle}
          </button>
        </div>
      ) : null}

      <form onSubmit={submit} className={cn("flex items-end gap-2 p-3", questionGroups.length > 0 && !(fresh && !subject) ? "pt-1" : "border-t border-line")}>
        <label htmlFor={ADVISOR_INPUT_ID} className="sr-only">
          {advisorCopy.placeholder}
        </label>
        <textarea
          id={ADVISOR_INPUT_ID}
          rows={1}
          dir={question ? textDir(draft) : "rtl"}
          value={draft}
          maxLength={MAX_QUESTION_CHARS}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={advisorCopy.placeholder}
          className="ma-input max-h-36 min-h-11 flex-1 resize-none py-2 text-sm leading-7 max-sm:text-base [field-sizing:content]"
        />
        <button type="submit" disabled={busy || unfinished} aria-label={advisorCopy.send} className="ma-btn ma-btn--primary ma-btn--icon size-11 shrink-0">
          <Send aria-hidden="true" className="size-5 fill-none rtl:-scale-x-100" />
        </button>
      </form>
        </>
      ) : (
        <AdvisorSupport />
      )}
      </div>

      <AdvisorLoginDialog />
    </section>
  );
}

function AdvisorTabButton({
  tab,
  active,
  onSelect,
  icon,
  children,
}: {
  tab: AdvisorTab;
  active: boolean;
  onSelect: (tab: AdvisorTab) => void;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      id={`ma-advisor-tab-${tab}`}
      aria-selected={active}
      aria-controls="ma-advisor-tabpanel"
      onClick={() => onSelect(tab)}
      className={cn(
        "ma-btn ma-btn--bare ma-btn--sm min-h-10 flex-1 justify-center gap-1.5 text-sm",
        active ? "bg-accent/10 text-accent" : "text-fg-muted",
      )}
    >
      {icon}
      {children}
    </button>
  );
}
