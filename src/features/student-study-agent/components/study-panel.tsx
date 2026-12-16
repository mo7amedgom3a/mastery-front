"use client";

import { Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";

import { BidiText } from "@/components/content/bidi";
import { Button, ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import type { StudyConversation, StudyLimits, StudyMode } from "@/lib/api/study";
import { cn } from "@/lib/cn";
import { formatDate, formatNumber, formatTimeOfDay } from "@/lib/format";

import { MODE_SETTINGS, MODES } from "../model/copy";

/** Items to make, open and review, how answers are given, today's messages, and earlier conversations. */
export function StudyPanel({
  items,
  mode,
  settings,
  onMode,
  onSettings,
  limits,
  conversations,
  currentId,
  onOpen,
  onDelete,
}: {
  items: ReactNode;
  mode: StudyMode;
  settings: Record<string, string>;
  onMode: (mode: StudyMode) => void;
  onSettings: (settings: Record<string, string>) => void;
  limits: StudyLimits | null;
  conversations: StudyConversation[];
  currentId: string | null;
  onOpen: (id: string) => void;
  onDelete: (id: string) => Promise<void>;
}) {
  return (
    // `relative`: the hidden radio inputs scroll with their labels, not with the page.
    <div className="relative flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto">
      {items}
      <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
        <legend className="mb-2 p-0 text-sm font-bold">طريقة الشرح</legend>
        {MODES.map((item) => (
          <label
            key={item.value}
            className={cn(
              "flex min-h-11 cursor-pointer flex-col justify-center rounded-ctl px-3 py-2 has-focus-visible:outline-2 has-focus-visible:outline-focus",
              item.value === mode ? "bg-fg text-surface" : "hover:bg-(--fill-soft)",
            )}
          >
            <input type="radio" name="study-mode" value={item.value} checked={item.value === mode} onChange={() => onMode(item.value)} className="sr-only" />
            <span className="text-sm font-semibold">{item.label}</span>
            <span className={cn("text-xs leading-5", item.value === mode ? "opacity-80" : "text-fg-muted")}>{item.hint}</span>
          </label>
        ))}
        {mode === "custom" ? (
          <div className="flex flex-col gap-3 pt-2">
            {MODE_SETTINGS.map((setting) => (
              <div key={setting.name} className="ma-field">
                <label htmlFor={`study-${setting.name}`} className="ma-label">
                  {setting.label}
                </label>
                <select
                  id={`study-${setting.name}`}
                  className="ma-select"
                  value={settings[setting.name] ?? ""}
                  onChange={(event) => {
                    const rest = Object.fromEntries(Object.entries(settings).filter(([name]) => name !== setting.name));
                    onSettings(event.target.value ? { ...rest, [setting.name]: event.target.value } : rest);
                  }}
                >
                  <option value="">تلقائي</option>
                  {setting.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        ) : null}
      </fieldset>

      {limits ? <TodayLimits limits={limits} /> : null}

      <section aria-labelledby="study-history-title" className="flex flex-col gap-1">
        <h3 id="study-history-title" className="m-0 mb-1 text-sm font-bold">
          محادثاتك
        </h3>
        {conversations.length === 0 ? (
          <p className="m-0 text-sm leading-6 text-fg-muted">تظهر محادثاتك هنا بعد أول سؤال.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {conversations.map((item) => (
              <ConversationRow key={item.conversation_id} item={item} current={item.conversation_id === currentId} onOpen={onOpen} onDelete={onDelete} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function TodayLimits({ limits }: { limits: StudyLimits }) {
  const percent = limits.messages_limit > 0 ? Math.min(100, (limits.messages_used / limits.messages_limit) * 100) : 100;
  return (
    <section aria-labelledby="study-limits-title" className="flex flex-col gap-2">
      <h3 id="study-limits-title" className="m-0 flex items-baseline justify-between gap-2 text-sm font-bold">
        رسائل اليوم
        <span className="font-normal text-fg-muted tabular-nums">
          {formatNumber(limits.messages_used)} من {formatNumber(limits.messages_limit)}
        </span>
      </h3>
      <div
        role="progressbar"
        aria-labelledby="study-limits-title"
        aria-valuemin={0}
        aria-valuemax={limits.messages_limit}
        aria-valuenow={limits.messages_used}
        className="h-1.5 overflow-hidden rounded-full bg-(--fill-soft)"
      >
        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${percent}%` }} />
      </div>
      <p className="m-0 text-xs leading-5 text-fg-muted">تتجدد الساعة {formatTimeOfDay(new Date(limits.resets_at))}</p>
      {limits.plan ? null : (
        <ButtonLink href={routes.subscriptions} variant="soft" size="sm" block>
          اشترك لرسائل أكثر
        </ButtonLink>
      )}
    </section>
  );
}

function ConversationRow({ item, current, onOpen, onDelete }: { item: StudyConversation; current: boolean; onOpen: (id: string) => void; onDelete: (id: string) => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const [state, setState] = useState<"idle" | "deleting" | "failed">("idle");
  const title = item.title || "محادثة بلا عنوان";

  if (asking) {
    return (
      <li className="flex flex-col gap-2 rounded-ctl bg-(--fill-soft) p-3 text-sm">
        <p className="m-0">
          حذف «<BidiText text={title} />»؟
        </p>
        {state === "failed" ? (
          <p role="alert" className="m-0 text-danger">
            تعذّر حذف المحادثة.
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={state === "deleting"}
            onClick={() => {
              setState("deleting");
              onDelete(item.conversation_id).catch(() => setState("failed"));
            }}
          >
            حذف
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
            إلغاء
          </Button>
        </div>
      </li>
    );
  }
  return (
    <li className={cn("flex items-center rounded-ctl", current ? "bg-(--fill-soft)" : "hover:bg-(--fill-soft)")}>
      <button
        type="button"
        onClick={() => onOpen(item.conversation_id)}
        aria-current={current ? "true" : undefined}
        className="flex min-h-11 min-w-0 flex-1 cursor-pointer flex-col items-start justify-center border-0 bg-transparent px-3 py-1.5 text-start font-[inherit] text-fg"
      >
        <BidiText text={title} className="w-full truncate text-sm font-medium" />
        <span className="text-xs text-fg-muted">{formatDate(item.last_message_at ?? item.created_at)}</span>
      </button>
      <button
        type="button"
        onClick={() => {
          setState("idle");
          setAsking(true);
        }}
        aria-label={`حذف المحادثة: ${title}`}
        className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0"
      >
        <Trash2 aria-hidden="true" className="size-4 text-fg-muted" />
      </button>
    </li>
  );
}
