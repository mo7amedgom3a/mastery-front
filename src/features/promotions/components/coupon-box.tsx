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
    min_not_met: "المبلغ أقل من الحد الأدنى لهذا الكوبون.",
    limit_reached: "استُخدم هذا الكوبون بالحد الأقصى.",
    not_eligible: "هذا الكوبون غير متاح لحسابك.",
  };
  return text[status ?? "invalid"] ?? text.invalid;
}

/**
 * The coupon step of every checkout: what is applied now, and an input that is always there to try a code.
 * An automatic discount stays until a typed code takes more off; a typed one that applied can be removed.
 */
export function CouponBox({
  applied,
  code,
  message,
  disabled,
  onApply,
  onRemove,
}: {
  applied: { code: string; auto: boolean; discount: ReactNode; detail?: ReactNode } | null;
  /** The code the visitor typed, kept while it isn't the one applied. */
  code: string | null;
  /** What became of that code. */
  message?: ReactNode;
  disabled?: boolean;
  onApply: (code: string) => void;
  onRemove: () => void;
}) {
  const inputId = useId();
  /** Null: showing the code already sent. */
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? code ?? "";
  const sent = Boolean(code) && value === code;
  const typedApplied = applied !== null && !applied.auto;

  return (
    <div className="flex flex-col gap-3">
      {applied ? (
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
      {typedApplied ? null : (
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
          <label className="text-sm font-bold" htmlFor={inputId}>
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
