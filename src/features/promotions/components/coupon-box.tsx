"use client";

import { TicketPercent, X } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { cn } from "@/lib/cn";

/** Why a typed code isn't the one applied. `notApplicable` depends on what is being bought. */
export function couponProblem(status: string | null | undefined, notApplicable: string): string {
  const text: Record<string, string> = {
    better_applied: "لديك خصم أكبر مُطبّق بالفعل، فلم نستخدم هذا الكود.",
    invalid: "الكود غير صحيح.",
    inactive: "هذا الكوبون غير مفعّل حالياً.",
    not_started: "هذا الكوبون لم يبدأ بعد.",
    expired: "انتهت صلاحية هذا الكوبون.",
    not_applicable: notApplicable,
    wrong_cohort: "هذا الكوبون يخص دفعة أخرى من هذا الدبلوم.",
    min_not_met: "المبلغ أقل من الحد الأدنى لهذا الكوبون.",
    limit_reached: "استُخدم هذا الكوبون بالحد الأقصى.",
    not_eligible: "هذا الكوبون غير متاح لحسابك.",
  };
  return text[status ?? "invalid"] ?? text.invalid;
}

/**
 * The coupon step of every checkout: what is applied now, and an input to try a code.
 * An automatic discount stays until a typed code takes more off; a typed one that applied can be removed.
 * `compact` (the pay window, a plan's card): the applied discount is one line and the input waits behind
 * «لديك كود خصم؟», so the price stays the first thing read.
 */
export function CouponBox({
  applied,
  code,
  message,
  disabled,
  compact = false,
  onApply,
  onRemove,
}: {
  applied: { code: string; auto: boolean; discount: ReactNode; detail?: ReactNode } | null;
  /** The code the visitor typed, kept while it isn't the one applied. */
  code: string | null;
  /** What became of that code. */
  message?: ReactNode;
  disabled?: boolean;
  compact?: boolean;
  onApply: (code: string) => void;
  onRemove: () => void;
}) {
  const inputId = useId();
  /** Null: showing the code already sent. */
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? code ?? "";
  const sent = Boolean(code) && value === code;
  const typedApplied = applied !== null && !applied.auto;
  const [opened, setOpened] = useState(false);
  // A code that was typed and didn't apply keeps the input open, with what became of it.
  const showForm = !compact || opened || Boolean(code);

  return (
    <div className={cn("flex flex-col", compact ? "gap-2" : "gap-3")}>
      {applied && compact ? (
        <div className="flex items-center gap-2 text-sm leading-6" aria-live="polite">
          <TicketPercent aria-hidden="true" className="size-4 shrink-0 text-accent" />
          <span className="min-w-0 flex-1">
            {applied.auto ? (
              "خصم مُطبّق تلقائيًا"
            ) : (
              <>
                كوبون <bdi dir="ltr" className="font-bold">{applied.code}</bdi>
              </>
            )}
            : {applied.discount}
          </span>
          {typedApplied ? (
            <button
              type="button"
              className="ma-btn ma-btn--bare ma-btn--icon size-9"
              aria-label={`إزالة الكوبون ${applied.code}`}
              disabled={disabled}
              onClick={() => {
                setDraft(null);
                setOpened(false);
                onRemove();
              }}
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          ) : null}
        </div>
      ) : applied ? (
        <div className="flex items-start gap-3 rounded-control border border-dashed border-accent/60 bg-accent/10 px-3 py-2 text-sm leading-6" aria-live="polite">
          <TicketPercent aria-hidden="true" className="mt-1 size-4 shrink-0 text-accent" />
          <div className="flex min-w-0 flex-1 flex-col">
            <span>
              {applied.auto ? (
                <strong>خصم مُطبّق تلقائيًا</strong>
              ) : (
                <>
                  كوبون <bdi dir="ltr" className="font-bold">{applied.code}</bdi>
                </>
              )}
              : {applied.discount}
            </span>
            {applied.detail ? <span className="text-fg-muted">{applied.detail}</span> : null}
          </div>
          {typedApplied ? (
            <button
              type="button"
              className="ma-btn ma-btn--bare ma-btn--icon size-7"
              aria-label={`إزالة الكوبون ${applied.code}`}
              disabled={disabled}
              onClick={() => {
                setDraft(null);
                onRemove();
              }}
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          ) : null}
        </div>
      ) : null}
      {typedApplied || showForm ? null : (
        <button type="button" className="ma-link min-h-9 self-start text-sm font-semibold" aria-expanded={false} disabled={disabled} onClick={() => setOpened(true)}>
          {applied ? "لديك كود آخر؟" : "لديك كود خصم؟"}
        </button>
      )}
      {typedApplied || !showForm ? null : (
        <form
          className="flex flex-col gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            const next = value.replace(/\s+/g, "");
            setDraft(null);
            if (next && !sent) onApply(next);
            else onRemove();
          }}
        >
          <label className={cn("text-sm font-bold", compact && "sr-only")} htmlFor={inputId}>
            كود الخصم
          </label>
          <div className="flex items-stretch gap-2">
            <input
              id={inputId}
              className="ma-input min-w-0 flex-1"
              dir="ltr"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={40}
              placeholder="أدخل الكود"
              value={value}
              disabled={disabled}
              // Opened by the visitor a moment ago: ready to type.
              autoFocus={compact && opened}
              aria-describedby={message ? `${inputId}-message` : undefined}
              onChange={(event) => setDraft(event.target.value.toUpperCase())}
            />
            <button type="submit" className="ma-btn ma-btn--secondary shrink-0" disabled={disabled || !value.trim()}>
              {sent ? "إزالة" : "تطبيق"}
            </button>
          </div>
          <p id={`${inputId}-message`} role="status" className={cn("m-0 text-sm leading-6 text-fg-muted", !message && "sr-only")}>
            {message}
          </p>
        </form>
      )}
    </div>
  );
}
