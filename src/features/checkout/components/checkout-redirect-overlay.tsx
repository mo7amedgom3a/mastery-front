"use client";

import { Lock } from "lucide-react";
import { useEffect, useState } from "react";

import { trackCheckout } from "@/lib/observability/behavior";

import type { CheckoutPhase } from "../api/use-start-checkout";

/** The browser normally leaves within a second or two; after this the visitor gets a way forward. */
const REDIRECT_STALL_MS = 5_000;
/** Creating the order takes a few seconds, more when the provider is slow. */
const PREPARING_STALL_MS = 20_000;

type CheckoutRedirectOverlayProps = {
  phase: CheckoutPhase;
  /** The payment page, offered as a link when the browser hasn't left by itself. */
  checkoutUrl?: string | null;
  /** Closes the overlay and frees the pay button. */
  onCancel?: () => void;
  /** Wording for flows that do not end on the payment page (e.g. free enrollment). */
  preparingText?: string;
  redirectingText?: string;
};

/**
 * Covers the page while the order and the payment session are being created, and until the browser
 * has left for the payment page: nothing else can be pressed meanwhile, and the visitor sees why they
 * wait. A wait that takes too long never traps them: they can open the payment page or go back.
 */
export function CheckoutRedirectOverlay({ phase, ...props }: CheckoutRedirectOverlayProps) {
  if (phase === "idle") return null;
  // Keyed: each phase has its own wait.
  return <Overlay key={phase} phase={phase} {...props} />;
}

function Overlay({
  phase,
  checkoutUrl,
  onCancel,
  preparingText = "جارٍ تجهيز طلبك…",
  redirectingText = "جارٍ تحويلك إلى صفحة الدفع الآمنة…",
}: CheckoutRedirectOverlayProps) {
  const [stalled, setStalled] = useState(false);
  const redirecting = phase === "redirecting";
  const canEscape = Boolean(onCancel);

  useEffect(() => {
    if (!canEscape) return;
    const timer = setTimeout(
      () => {
        setStalled(true);
        trackCheckout("redirect_stalled", { phase });
      },
      redirecting ? REDIRECT_STALL_MS : PREPARING_STALL_MS,
    );
    // The page left for the payment page, so nothing stalled. Without this, the timer resumes when the
    // visitor presses "back" and reports a stall that never happened.
    const onLeave = () => clearTimeout(timer);
    window.addEventListener("pagehide", onLeave);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", onLeave);
    };
  }, [canEscape, phase, redirecting]);

  return (
    <div role="status" aria-live="polite" className="fixed inset-0 z-50 grid place-items-center bg-ink/70 p-4">
      <div className="flex w-[min(24rem,100%)] flex-col items-center gap-4 rounded-panel bg-surface p-8 text-center text-fg">
        <span aria-hidden="true" className="is-loading ma-btn ma-btn--primary ma-btn--icon size-14 rounded-full">
          <Lock className="size-6 fill-none" />
        </span>
        <p className="m-0 text-lg font-bold">{redirecting ? redirectingText : preparingText}</p>
        {stalled ? (
          <>
            <p className="m-0 text-sm leading-6 text-fg-muted">
              {redirecting ? "لم تفتح صفحة الدفع بعد؟ افتحها من هنا." : "يستغرق التجهيز وقتاً أطول من المعتاد. يمكنك الانتظار أو المحاولة مجدداً."}
            </p>
            {redirecting && checkoutUrl ? (
              <a href={checkoutUrl} className="ma-btn ma-btn--primary ma-btn--block">
                افتح صفحة الدفع
              </a>
            ) : null}
            <button type="button" onClick={onCancel} className="ma-btn ma-btn--ghost ma-btn--block">
              العودة والمحاولة مجدداً
            </button>
          </>
        ) : (
          <p className="m-0 text-sm leading-6 text-fg-muted">لا تغلق الصفحة ولا تضغط زر الرجوع.</p>
        )}
      </div>
    </div>
  );
}
