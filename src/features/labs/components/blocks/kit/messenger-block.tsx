"use client";

import { CheckCheck, FileText, Image as ImageIcon, Link2, MapPin, Mic, Paperclip } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/cn";

import type { LabCondition, LiveBlock } from "../../../api";
import { decisionKey, type DecisionOption } from "../../../model/blocks-state";
import { useKit } from "./runtime";

type Attachment = { kind?: string; name?: string; meta?: string; url?: string };
type Step = {
  id: string;
  kind: "message" | "reply" | "note";
  from?: "persona" | "learner" | "other" | "system";
  sender?: string;
  text?: string;
  subject?: string;
  at?: string;
  attachment?: Attachment;
  delay_ms?: number;
  prompt?: string;
  options?: (DecisionOption & { reply?: string })[];
  goto?: string;
  end?: boolean;
  visible_when?: LabCondition[];
};

type Item =
  | { type: "message"; step: Step }
  | { type: "answer"; step: Step; option: DecisionOption & { reply?: string } }
  | { type: "pending"; step: Step };

/** The thread as far as the learner has reached: same flow as the backend explorer. */
function play(steps: Step[], choices: Record<string, string>, blockId: string, visible: (c?: LabCondition[]) => boolean): Item[] {
  const order = new Map(steps.map((step, index) => [step.id, index]));
  const items: Item[] = [];
  let index = 0;
  let guard = 0;
  while (index < steps.length && guard++ < 200) {
    const step = steps[index];
    if (step.visible_when?.length && !visible(step.visible_when)) {
      index += 1;
      continue;
    }
    if (step.kind === "reply") {
      const chosen = choices[decisionKey(blockId, step.id)];
      const option = step.options?.find((candidate) => candidate.id === chosen);
      if (!option) {
        items.push({ type: "pending", step });
        return items;
      }
      items.push({ type: "answer", step, option });
      if (option.next_page) return items;
      index = option.goto && order.has(option.goto) ? order.get(option.goto)! : index + 1;
      continue;
    }
    items.push({ type: "message", step });
    if (step.end) return items;
    index = step.goto && order.has(step.goto) ? order.get(step.goto)! : index + 1;
  }
  return items;
}

const ATTACHMENT_ICON = { pdf: FileText, image: ImageIcon, voice: Mic, file: Paperclip, link: Link2, location: MapPin } as const;

/**
 * The `messenger` block: a WhatsApp, email, SMS or Slack thread. Incoming messages appear with a
 * short typing beat; at each reply step the learner picks a scored reply that is sent as their message.
 */
export function MessengerBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const props = block.props;
  const skin = String(props.skin ?? "whatsapp");
  const steps = useMemo(() => ((props.thread as Step[] | undefined) ?? []).filter((step) => step && step.id), [props.thread]);
  const contact = (props.contact as Record<string, string> | undefined) ?? {};
  const items = play(steps, kit.state.choices, block.id, kit.visible);
  const typingEnabled = props.typing !== false;

  // Reveal incoming messages one by one after the learner's latest reply (typing beat).
  const [shown, setShown] = useState(items.length);
  const previous = useRef(items.length);
  useEffect(() => {
    if (!typingEnabled || items.length <= previous.current) {
      previous.current = items.length;
      setShown(items.length);
      return;
    }
    const start = previous.current;
    previous.current = items.length;
    let current = start;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      current += 1;
      setShown(current);
      if (current < items.length) timer = setTimeout(next, Math.min(2500, items[current]?.step.delay_ms ?? 700));
    };
    timer = setTimeout(next, Math.min(2500, items[start]?.step.delay_ms ?? 500));
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length, typingEnabled]);

  const visibleItems = items.slice(0, Math.max(1, shown));
  const typing = shown < items.length;
  const pending = !typing ? visibleItems.find((item): item is Extract<Item, { type: "pending" }> => item.type === "pending") : undefined;
  const learnerName = String(props.learner_name ?? "أنت");
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [visibleItems.length, typing]);

  const header = (
    <div
      className={cn(
        "flex items-center gap-3 px-4 py-3",
        skin === "whatsapp" ? "bg-[var(--wa-header)] text-white" : "border-b border-line bg-[color-mix(in_oklab,var(--text)_6%,transparent)] text-fg",
      )}
    >
      <Avatar name={contact.name ?? ""} url={contact.avatar_url} />
      <div className="min-w-0 flex-1">
        <strong className="block truncate text-sm">{skin === "email" ? kit.text(props.title) || contact.name : contact.name}</strong>
        <span className={cn("block truncate text-xs", skin === "whatsapp" ? "text-white/75" : "text-fg-muted")}>
          {typing && skin !== "email" ? "يكتب الآن…" : [contact.role, contact.status].filter(Boolean).join(" · ")}
        </span>
      </div>
    </div>
  );

  return (
    <div className="overflow-hidden rounded-panel border border-line bg-surface text-fg">
      {header}
      <div
        ref={scrollRef}
        className={cn(
          "flex max-h-[min(60vh,560px)] flex-col gap-2 overflow-y-auto p-4",
          skin === "whatsapp" ? "bg-[var(--wa-canvas)]" : skin === "slack" ? "gap-3" : "",
        )}
        aria-live="polite"
      >
        {visibleItems.map((item) => {
          if (item.type === "pending") return null;
          if (item.type === "answer") {
            return (
              <Bubble key={item.step.id} skin={skin} mine name={learnerName} at={item.step.at} subject={undefined}>
                {kit.text(item.option.reply ?? item.option.label)}
              </Bubble>
            );
          }
          const step = item.step;
          if (step.kind === "note" || step.from === "system") {
            return (
              <div key={step.id} className="self-center rounded-full bg-[color-mix(in_oklab,var(--text)_6%,transparent)] px-3 py-1 text-center text-xs text-fg-muted">
                {kit.text(step.text)}
              </div>
            );
          }
          const mine = step.from === "learner";
          return (
            <Bubble
              key={step.id}
              skin={skin}
              mine={mine}
              name={mine ? learnerName : step.sender || contact.name || ""}
              at={step.at}
              subject={step.subject ? kit.text(step.subject) : undefined}
            >
              {step.text ? <span className="whitespace-pre-line">{kit.text(step.text)}</span> : null}
              {step.attachment ? <AttachmentChip attachment={step.attachment} /> : null}
            </Bubble>
          );
        })}
        {typing ? (
          <div className="self-start rounded-panel bg-surface px-3 py-2 text-fg-muted" aria-label="يكتب">
            <span className="inline-flex gap-1">
              <span className="size-1.5 animate-bounce rounded-full bg-current" />
              <span className="size-1.5 animate-bounce rounded-full bg-current [animation-delay:120ms]" />
              <span className="size-1.5 animate-bounce rounded-full bg-current [animation-delay:240ms]" />
            </span>
          </div>
        ) : null}
      </div>
      {pending ? (
        <div className="flex flex-col gap-2 border-t border-line bg-surface p-3">
          <span className="text-xs text-fg-muted">{kit.text(pending.step.prompt) || "اختر ردّك"}</span>
          {(pending.step.options ?? []).map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => kit.decide(block, decisionKey(block.id, pending.step.id), option, Boolean(option.next_page))}
              className="rounded-photo border border-line p-3 text-start text-sm leading-6 transition-colors hover:border-accent"
            >
              {kit.text(option.label)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function Avatar({ name, url }: { name: string; url?: string }) {
  // Author-provided avatar URL of any host: next/image would need each host allow-listed.
  // eslint-disable-next-line @next/next/no-img-element
  if (url) return <img src={url} alt="" className="size-9 rounded-full object-cover" />;
  return (
    <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-[color-mix(in_oklab,var(--text)_6%,transparent)] text-sm font-bold text-fg">
      {name.trim().charAt(0) || "؟"}
    </span>
  );
}

export function Bubble({
  skin,
  mine,
  name,
  at,
  subject,
  children,
}: {
  skin: string;
  mine: boolean;
  name: string;
  at?: string;
  subject?: string;
  children: React.ReactNode;
}) {
  if (skin === "email") {
    return (
      <article className={cn("rounded-panel border p-3 text-sm leading-7", mine ? "border-accent/40 bg-accent/5" : "border-line bg-surface")}>
        <header className="mb-1 flex flex-wrap items-baseline justify-between gap-2 text-xs text-fg-muted">
          <span>
            <strong className="text-fg">{name}</strong>
            {subject ? ` · ${subject}` : ""}
          </span>
          {at ? <time>{at}</time> : null}
        </header>
        {children}
      </article>
    );
  }
  if (skin === "slack") {
    return (
      <div className="flex gap-3 text-sm leading-7">
        <Avatar name={name} />
        <div className="min-w-0">
          <span className="text-xs">
            <strong>{name}</strong> {at ? <time className="text-fg-muted">{at}</time> : null}
          </span>
          <div>{children}</div>
        </div>
      </div>
    );
  }
  const whatsapp = skin === "whatsapp";
  return (
    <div
      className={cn(
        "max-w-[85%] rounded-panel px-3 py-2 text-sm leading-6 shadow-sm",
        mine
          ? cn("self-end", whatsapp ? "bg-[var(--wa-out)] text-[var(--wa-ink)]" : "bg-accent text-white")
          : cn("self-start", whatsapp ? "bg-[var(--wa-in)] text-[var(--wa-ink)]" : "bg-[color-mix(in_oklab,var(--text)_6%,transparent)] text-fg"),
      )}
    >
      {children}
      {at ? (
        <span className="mt-0.5 flex items-center justify-end gap-1 text-[10px] opacity-60">
          <time>{at}</time>
          {mine && whatsapp ? <CheckCheck aria-hidden className="size-3" /> : null}
        </span>
      ) : null}
    </div>
  );
}

function AttachmentChip({ attachment }: { attachment: Attachment }) {
  const Icon = ATTACHMENT_ICON[(attachment.kind as keyof typeof ATTACHMENT_ICON) ?? "file"] ?? Paperclip;
  const body = (
    <span className="mt-1 flex items-center gap-2 rounded-photo bg-[color-mix(in_oklab,currentColor_8%,transparent)] p-2 text-xs">
      <Icon aria-hidden className="size-4" />
      <span className="min-w-0 flex-1 truncate">{attachment.name || attachment.kind}</span>
      {attachment.meta ? <span className="opacity-70">{attachment.meta}</span> : null}
    </span>
  );
  return attachment.url && /^https:\/\//.test(attachment.url) ? (
    <a href={attachment.url} target="_blank" rel="noreferrer noopener" className="text-inherit no-underline">
      {body}
    </a>
  ) : (
    body
  );
}
