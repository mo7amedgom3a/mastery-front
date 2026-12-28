"use client";

import { CalendarClock, Lock, ShieldCheck, Wallet, X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

import { cn } from "@/lib/cn";

/** Pay the whole price, or split it into the academy's own monthly payments. */
export type PayTab = "now" | "installments";

type PayWindowProps = {
  title: string;
  /** What is being bought. */
  subject: ReactNode;
  busy: boolean;
  onClose: () => void;
  /** Left out when there is only one way to pay: a gift, a live diploma, a renewal. */
  tabs?: { active: PayTab; onChange: (tab: PayTab) => void; now: ReactNode; installments: ReactNode };
  /** The choices of the open tab. */
  children: ReactNode;
  /** What it costs: beside the choices on wide screens, under them on phones. */
  summary: ReactNode;
  /** The error and the pay button; stays in view on phones. */
  action: ReactNode;
  /** Covers everything while the payment page opens. */
  overlay: ReactNode;
};

/**
 * The window «اشترِ الآن» and «اشترك الآن» open: two tabs («ادفع الآن», «قسّط الآن»), the choices, the price and one
 * button. A sheet from the bottom edge on phones.
 */
export function PayWindow({ title, subject, busy, onClose, tabs, children, summary, action, overlay }: PayWindowProps) {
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
      className="m-auto max-h-[calc(100svh-2rem)] w-[min(60rem,calc(100vw-2rem))] max-w-none flex-col overflow-hidden rounded-panel border border-line-strong bg-surface p-0 text-start text-fg backdrop:bg-ink/70 open:flex max-sm:mb-0 max-sm:max-h-[94svh] max-sm:w-full max-sm:rounded-b-none"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 px-5 pt-5 pb-4 sm:px-8 sm:pt-7">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="m-0 text-2xl leading-9 font-bold">
            {title}
          </h2>
          <p className="m-0 mt-1 leading-7 text-fg-muted">{subject}</p>
        </div>
        <button type="button" onClick={close} disabled={busy} aria-label="إغلاق" className="ma-btn ma-btn--bare ma-btn--icon size-11 shrink-0">
          <X aria-hidden="true" className="size-5 fill-none" />
        </button>
      </header>

      {tabs ? <PayTabs id={id} disabled={busy} {...tabs} /> : null}

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-line">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_21.5rem]">
          <div
            {...(tabs ? { role: "tabpanel", id: `${id}-panel`, "aria-labelledby": `${id}-${tabs.active}` } : {})}
            className="flex min-w-0 flex-col gap-6 px-5 py-6 sm:px-8"
          >
            {children}
          </div>
          {/* On phones the box is left out of the layout, so the button can stick to the bottom of the whole window. */}
          <div className="contents lg:block lg:border-s lg:border-line lg:bg-fg/[0.04]">
            <div className="contents lg:sticky lg:top-0 lg:flex lg:flex-col lg:gap-5 lg:p-6">
              <div className="flex min-w-0 flex-col gap-4 border-t border-line bg-fg/[0.04] px-5 py-6 sm:px-8 lg:border-0 lg:bg-transparent lg:p-0">{summary}</div>
              <div className="sticky bottom-0 z-[1] flex flex-col gap-3 border-t border-line bg-surface px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8 lg:static lg:border-0 lg:bg-transparent lg:p-0">
                {action}
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* Inside the dialog: a modal dialog sits above everything else on the page. */}
      {overlay}
    </dialog>
  );
}

const TABS = [
  { id: "now", label: "ادفع الآن", Icon: Wallet },
  { id: "installments", label: "قسّط الآن", Icon: CalendarClock },
] as const;

function PayTabs({ id, disabled, active, onChange, now, installments }: { id: string; disabled: boolean } & NonNullable<PayWindowProps["tabs"]>) {
  const hints = { now, installments };
  return (
    <div role="tablist" aria-label="كيف تريد أن تدفع؟" className="grid shrink-0 grid-cols-2 gap-1 px-5 sm:px-8">
      {TABS.map(({ id: tab, label, Icon }) => {
        const selected = tab === active;
        return (
          <button
            key={tab}
            id={`${id}-${tab}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${id}-panel`}
            tabIndex={selected ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(tab)}
            onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === "Home" ? "now" : event.key === "End" ? "installments" : tab === "now" ? "installments" : "now";
              onChange(next);
              document.getElementById(`${id}-${next}`)?.focus();
            }}
            className={cn(
              "flex min-h-16 min-w-0 cursor-pointer items-center gap-3 rounded-t-panel border-0 border-b-[3px] px-3 py-2.5 text-start transition-colors sm:px-4",
              selected ? "border-accent bg-accent/10 text-fg" : "border-transparent bg-transparent text-fg-muted hover:bg-surface-alt hover:text-fg",
            )}
          >
            <Icon aria-hidden="true" className={cn("size-6 shrink-0 fill-none max-[22rem]:hidden", selected && "text-accent")} />
            <span className="flex min-w-0 flex-col">
              <span className="text-base leading-6 font-bold sm:text-lg">{label}</span>
              <span className="text-xs leading-5 sm:text-sm">{hints[tab]}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** One line of the price. */
export function SummaryRow({ label, children, strong = false }: { label: ReactNode; children: ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4", strong ? "border-t border-line-strong pt-4" : "text-sm leading-6 text-fg-muted")}>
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
      <p className="m-0 flex items-start gap-2 text-xs leading-5 text-fg-muted sm:text-sm sm:leading-6 max-lg:[@media(max-height:740px)]:hidden">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 fill-none" />
        {note}
      </p>
    </>
  );
}

/** What the customer reads before leaving for the payment page. */
export function paymentNote(way: "card" | "installments" | "tamara", tamaraCurrency?: string): string {
  if (way === "tamara") return `ستنتقل إلى صفحة تمارا الآمنة لاختيار خطتك وإتمام الدفع ب${tamaraCurrency ?? "عملة بلدك"}.`;
  if (way === "installments") return "تدفع القسط الأول في صفحة Stripe الآمنة، وتُحفظ بطاقتك لدى Stripe لسحب بقية الأقساط. لا نرى بياناتها.";
  return "تتم عملية الدفع في صفحة Stripe الآمنة. لا نحفظ بيانات بطاقتك.";
}
