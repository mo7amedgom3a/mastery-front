"use client";

import { Lock, ShieldCheck, X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

import { cn } from "@/lib/cn";

type PayWindowProps = {
  title: string;
  /** What is being bought. */
  subject: ReactNode;
  busy: boolean;
  onClose: () => void;
  /** The ways to pay, each with its own choices (`PayWays`), and anything bought with it. */
  children: ReactNode;
  /** What it costs, under the choices. */
  summary: ReactNode;
  /** The error and the pay button; stays in view on phones. */
  action: ReactNode;
  /** Covers everything while the payment page opens. */
  overlay: ReactNode;
};

/**
 * The window «اشترِ الآن» and «اشترك الآن» open: one column with the ways to pay, the price and one button.
 * A sheet from the bottom edge on phones.
 */
export function PayWindow({ title, subject, busy, onClose, children, summary, action, overlay }: PayWindowProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  // Nothing closes the window while the order is being prepared: the redirect follows.
  const close = () => {
    if (!busy) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        // Click on the backdrop (the dialog element itself) closes it.
        if (event.target === event.currentTarget) close();
      }}
      aria-labelledby={`${id}-title`}
      className="m-auto max-h-[calc(100svh-2rem)] w-[min(34rem,calc(100vw-2rem))] max-w-none flex-col overflow-hidden rounded-panel border border-line-strong bg-surface p-0 text-start text-fg backdrop:bg-ink/70 open:flex max-sm:mb-0 max-sm:max-h-[94svh] max-sm:w-full max-sm:rounded-b-none"
    >
      <header className="flex shrink-0 items-center justify-between gap-4 px-5 pt-4 pb-3 sm:px-6 sm:pt-5">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="m-0 text-xl leading-8 font-bold">
            {title}
          </h2>
          <p className="m-0 truncate text-sm leading-6 text-fg-muted">{subject}</p>
        </div>
        <button type="button" onClick={close} disabled={busy} aria-label="إغلاق" className="ma-btn ma-btn--bare ma-btn--icon size-11 shrink-0">
          <X aria-hidden="true" className="size-5 fill-none" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="flex min-w-0 flex-col gap-5 px-5 pt-1 pb-5 sm:px-6">{children}</div>
        <div className="flex min-w-0 flex-col gap-3 border-t border-line px-5 py-4 sm:px-6">{summary}</div>
        {/* Sticks to the bottom of the window while the choices scroll under it. */}
        <div className="sticky bottom-0 z-[1] flex flex-col gap-2.5 border-t border-line bg-surface px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">{action}</div>
      </div>
      {/* Inside the dialog: a modal dialog sits above everything else on the page. */}
      {overlay}
    </dialog>
  );
}

/** One line of the price; `strong` is what is paid now. */
export function SummaryRow({ label, children, strong = false }: { label: ReactNode; children: ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4", !strong && "text-sm leading-6 text-fg-muted")}>
      <span className={cn("min-w-0", strong && "font-bold")}>{label}</span>
      <span className={cn("shrink-0", strong ? "text-2xl font-bold" : "font-medium text-fg")}>{children}</span>
    </div>
  );
}

/** The error, the pay button and who takes the payment. */
export function PayAction({ error, busy, disabled, onPay, note, children }: { error: string | null; busy: boolean; disabled: boolean; onPay: () => void; note: string; children: ReactNode }) {
  return (
    <>
      {error ? (
        <p role="alert" className="m-0 border-s-4 border-pink ps-3 text-sm leading-6 font-medium">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        onClick={onPay}
        disabled={busy || disabled}
        aria-busy={busy}
        className={cn("ma-btn ma-btn--primary ma-btn--lg ma-btn--block gap-2", busy && "is-loading")}
      >
        <Lock aria-hidden="true" className="size-5 fill-none" />
        <span>{busy ? "جارٍ تجهيز الدفع…" : children}</span>
      </button>
      <p className="m-0 flex items-center justify-center gap-1.5 text-xs leading-5 text-fg-muted [@media(max-height:740px)]:hidden">
        <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0 fill-none" />
        {note}
      </p>
    </>
  );
}

/** Who takes the payment, in one short line under the button. */
export function paymentNote(way: "card" | "installments" | "tamara", tamaraCurrency?: string): string {
  if (way === "tamara") return `تُكمل الدفع في صفحة تمارا ب${tamaraCurrency ?? "عملة بلدك"}.`;
  if (way === "installments") return "دفع آمن عبر Stripe، وتُحفظ بطاقتك لديه لسحب الأقساط.";
  return "دفع آمن عبر Stripe.";
}
