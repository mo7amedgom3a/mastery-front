"use client";

import { RotateCcw, SendHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";

import { LabAiError, type LiveBlock } from "../../../api";
import { Avatar, Bubble } from "./messenger-block";
import { useKit, type KitAiAnswer } from "./runtime";

type Line = { id: string; who: "learner" | "character" | "note"; text: string };
/** A message that got no answer: it stays in the box to send again, under the same id (it counts once). */
type Failed = { text: string; turnId: string; error: LabAiError };

const MAX_CHARS = 2000;
const OFF_SCENE_NOTE = "هذه الرسالة خارج موضوع الموقف، فلم تُحسب ضمن المحادثة.";

function turnId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return `t-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * The `ai_chat` block: a free conversation with a live character of the scenario. The learner
 * writes anything; the server builds the character's brief, a model answers in role, and whatever
 * the character signals changes the run there. This block only shows the words: it never sees the
 * character's goal, facts or signals.
 */
export function AiChatBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const props = block.props;
  const personaId = String(props.persona ?? "");
  const skin = ["whatsapp", "chat", "email"].includes(String(props.skin)) ? String(props.skin) : "whatsapp";
  const persona = kit.personas.find((item) => item.id === personaId);
  const spec = kit.ai.spec?.personas.find((item) => item.persona === personaId);
  const name = persona?.name ?? personaId;
  const opening = spec?.opening?.trim() || "";

  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState("");
  /** The character's reply as it is written; null when nothing is on its way. */
  const [writing, setWriting] = useState<string | null>(null);
  /** The learner's message on its way, shown while the character writes. */
  const [sending, setSending] = useState("");
  const [failed, setFailed] = useState<Failed | null>(null);
  const [turns, setTurns] = useState<number | null>(null);
  const [onward, setOnward] = useState<Pick<KitAiAnswer, "moved" | "ended"> | null>(null);
  const touched = useRef(false);
  const counter = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Back on this page, or after a reload: the conversation as the server holds it.
  // The runner hands a new function on every render: read it once per character, not per render.
  const history = useRef(kit.ai.history);
  useEffect(() => {
    history.current = kit.ai.history;
  });
  const canAsk = kit.ai.available && Boolean(spec);
  useEffect(() => {
    if (!canAsk) return;
    let alive = true;
    void history.current(personaId).then((stored) => {
      if (!alive || !stored || touched.current) return;
      setLines(stored.messages.map((message, index) => ({ id: `h${index}`, who: message.who, text: message.text })));
      setTurns(stored.turns);
    });
    return () => {
      alive = false;
    };
  }, [personaId, canAsk]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [lines.length, writing]);

  const maxTurns = spec?.max_turns ?? 0;
  const taken = Math.max(turns ?? 0, kit.state.ai[personaId]?.turns ?? 0);
  const left = Math.max(0, maxTurns - taken);
  const busy = writing !== null;
  const over = maxTurns > 0 && left === 0;
  const finished = Boolean(kit.result);
  const closed = over || finished || Boolean(onward) || !kit.ai.available || !spec;

  const send = async (text: string, id: string) => {
    touched.current = true;
    setFailed(null);
    setSending(text);
    setWriting("");
    try {
      const answer = await kit.ai.talk(personaId, text, {
        clientTurnId: id,
        onDelta: (piece) => setWriting((current) => (current ?? "") + piece),
        onReset: () => setWriting(""),
      });
      counter.current += 1;
      const key = `m${counter.current}`;
      setLines((current) => [
        ...current,
        { id: `${key}q`, who: "learner", text },
        { id: `${key}a`, who: "character", text: answer.reply },
        ...(answer.mode === "off_scene" ? [{ id: `${key}n`, who: "note" as const, text: OFF_SCENE_NOTE }] : []),
      ]);
      setTurns(answer.turns);
      if (answer.moved || answer.ended) setOnward({ moved: answer.moved, ended: answer.ended });
    } catch (cause) {
      const error = cause instanceof LabAiError ? cause : new LabAiError("failed", "تعذّر إرسال رسالتك. حاول مرة أخرى.");
      setFailed({ text, turnId: id, error });
      setDraft(text);
    } finally {
      setWriting(null);
    }
  };

  const submit = () => {
    const text = draft.trim();
    if (!text || busy || closed) return;
    // The same words after a failure are the same turn: the server counts it once.
    const id = failed && failed.text === text ? failed.turnId : turnId();
    setDraft("");
    void send(text, id);
  };

  const title = kit.text(props.title);
  const placeholder = kit.text(props.placeholder) || "اكتب رسالتك…";
  const doneLabel = kit.text(props.done_label);
  const donePage = typeof props.done_page === "string" ? props.done_page : "";
  const height = Math.min(720, Math.max(280, Number(props.height ?? 520) || 520));
  const whatsapp = skin === "whatsapp";

  return (
    <div className="overflow-hidden rounded-panel border border-line bg-surface text-fg">
      <div
        className={cn(
          "flex items-center gap-3 px-4 py-3",
          whatsapp ? "bg-[var(--wa-header)] text-white" : "border-b border-line bg-[color-mix(in_oklab,var(--text)_6%,transparent)] text-fg",
        )}
      >
        <Avatar name={name} />
        <div className="min-w-0 flex-1">
          <strong className="block truncate text-sm">{title || name}</strong>
          <span className={cn("block truncate text-xs", whatsapp ? "text-white/75" : "text-fg-muted")}>
            {busy ? "يكتب الآن…" : [title ? name : null, persona?.role].filter(Boolean).join(" · ")}
          </span>
        </div>
        {maxTurns > 0 && kit.ai.available ? (
          <span className={cn("shrink-0 text-xs tabular-nums", whatsapp ? "text-white/75" : "text-fg-muted")}>
            {over ? "انتهت الرسائل" : `بقي ${left} من ${maxTurns}`}
          </span>
        ) : null}
      </div>

      <div
        ref={scrollRef}
        className={cn("flex flex-col gap-2 overflow-y-auto p-4", whatsapp ? "bg-[var(--wa-canvas)]" : "")}
        style={{ maxHeight: `min(60vh, ${height}px)`, minHeight: 160 }}
        aria-live="polite"
      >
        {kit.ai.mode === "scripted" ? (
          <div className="self-center rounded-full bg-[color-mix(in_oklab,var(--text)_6%,transparent)] px-3 py-1 text-center text-xs text-fg-muted">
            نسخة مكتوبة مسبقًا: الردود هنا ثابتة وليست من الذكاء الاصطناعي.
          </div>
        ) : null}
        {opening ? (
          <Bubble skin={skin} mine={false} name={name} subject={undefined}>
            <span className="whitespace-pre-line">{opening}</span>
          </Bubble>
        ) : null}
        {lines.map((line) =>
          line.who === "note" ? (
            <div key={line.id} className="self-center rounded-full bg-[color-mix(in_oklab,var(--text)_6%,transparent)] px-3 py-1 text-center text-xs text-fg-muted">
              {line.text}
            </div>
          ) : (
            <Bubble key={line.id} skin={skin} mine={line.who === "learner"} name={line.who === "learner" ? "أنت" : name} subject={undefined}>
              <span className="whitespace-pre-line">{line.text}</span>
            </Bubble>
          ),
        )}
        {busy && sending ? (
          <Bubble skin={skin} mine name="أنت" subject={undefined}>
            <span className="whitespace-pre-line">{sending}</span>
          </Bubble>
        ) : null}
        {busy ? (
          writing ? (
            <Bubble skin={skin} mine={false} name={name} subject={undefined}>
              <span className="whitespace-pre-line">{writing}</span>
            </Bubble>
          ) : (
            <div className="self-start rounded-panel bg-surface px-3 py-2 text-fg-muted" aria-label="يكتب">
              <span className="inline-flex gap-1">
                <span className="size-1.5 animate-bounce rounded-full bg-current" />
                <span className="size-1.5 animate-bounce rounded-full bg-current [animation-delay:120ms]" />
                <span className="size-1.5 animate-bounce rounded-full bg-current [animation-delay:240ms]" />
              </span>
            </div>
          )
        ) : null}
      </div>

      {failed ? <Refused failed={failed} /> : null}

      {onward ? (
        <div className="flex items-center justify-between gap-3 border-t border-line bg-surface p-3">
          <span className="text-sm leading-6 text-fg-muted">{onward.ended ? "انتهى الموقف بهذا الرد." : "انتقل الموقف إلى المرحلة التالية."}</span>
          <Button onClick={() => kit.ai.proceed(onward)}>{onward.ended ? "اعرض تقييمي" : "متابعة"}</Button>
        </div>
      ) : !kit.ai.available || !spec ? (
        <p className="m-0 border-t border-line bg-surface p-3 text-sm leading-6 text-fg-muted">
          {spec ? "المحادثة الحية تعمل عند تشغيل المعمل من رابط المعاينة أو بعد النشر." : `لا توجد شخصية حية بالمعرّف «${personaId}» في هذا السيناريو.`}
        </p>
      ) : (
        <form
          className="flex items-end gap-2 border-t border-line bg-surface p-3"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <label className="sr-only" htmlFor={`${block.id}-message`}>
            رسالتك إلى {name}
          </label>
          <textarea
            id={`${block.id}-message`}
            value={draft}
            onChange={(event) => setDraft(event.target.value.slice(0, MAX_CHARS))}
            onKeyDown={(event) => {
              // Enter sends, Shift+Enter breaks the line; not while an input method is composing.
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                submit();
              }
            }}
            rows={skin === "email" ? 4 : 1}
            disabled={closed}
            placeholder={over ? "انتهى عدد رسائل هذه المحادثة." : finished ? "انتهى المعمل." : placeholder}
            className="max-h-40 min-h-11 flex-1 resize-y rounded-ctl border border-line bg-surface px-3 py-2.5 text-sm leading-6 text-fg outline-none placeholder:text-fg-muted focus-visible:border-accent disabled:opacity-60"
          />
          <Button type="submit" disabled={closed || busy || !draft.trim()} aria-label="إرسال" className="min-h-11 shrink-0">
            {failed ? <RotateCcw aria-hidden className="size-4" /> : <SendHorizontal aria-hidden className="size-4 rtl:-scale-x-100" />}
            <span className="hidden sm:inline">{failed ? "أعد الإرسال" : "إرسال"}</span>
          </Button>
        </form>
      )}

      {!onward && (doneLabel || donePage) && kit.ai.available && spec && !finished ? (
        <div className="flex justify-end border-t border-line bg-surface p-3">
          <Button variant="secondary" disabled={busy} onClick={() => kit.goTo(donePage)}>
            {doneLabel || "أنهيت المحادثة"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function Refused({ failed }: { failed: Failed }) {
  const { error } = failed;
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-t border-pink/40 bg-pink/10 px-3 py-2 text-sm leading-6 text-fg">
      <span>{error.message}</span>
      {error.code === "points_used_up" ? (
        <ButtonLink href={routes.studentPoints} size="sm">
          اشترِ نقاطًا
        </ButtonLink>
      ) : error.code === "ai_sign_in_required" ? (
        <ButtonLink href={routes.login} size="sm">
          تسجيل الدخول
        </ButtonLink>
      ) : null}
    </div>
  );
}
