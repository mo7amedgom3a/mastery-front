"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarPlus, Lock, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { requestSignIn } from "@/features/auth/sign-in-gate/store";
import { usePaymentRedirect } from "@/features/checkout/api/use-payment-redirect";
import { CheckoutRedirectOverlay } from "@/features/checkout/components/checkout-redirect-overlay";
import { Money } from "@/components/shop/money";
import { routes } from "@/config/routes";
import { ApiError } from "@/lib/api/client";
import { commerceQueries, startBulkExtensionCheckout, type ExtendableEntitlement } from "@/lib/api/commerce";
import { cn } from "@/lib/cn";
import { formatCount, formatDate } from "@/lib/format";

const DAY_FORMS = { one: "يوم واحد", two: "يومان", few: "أيام", many: "يوماً" };

function expiryLabel(row: ExtendableEntitlement): string {
  if (!row.expires_at) return "";
  const expired = row.status === "expired" || new Date(row.expires_at).getTime() < Date.now();
  return `${expired ? "انتهى في" : "ينتهي في"} ${formatDate(row.expires_at)}`;
}

/**
 * Extend several programs with one payment: the student ticks the programs (soonest to expire first),
 * sees the total, and pays once on Stripe. Each program moves by its own extension offer after payment.
 */
export function BulkExtendDialog({ onClose, preselected = [] }: { onClose: () => void; preselected?: readonly string[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const list = useQuery(commerceQueries.extendable());
  const eligible = useMemo(() => (list.data ?? []).filter((row) => row.eligible && row.amount_minor), [list.data]);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(preselected));
  const [busy, setBusy] = useState(false);
  const redirect = usePaymentRedirect(() => setBusy(false));
  const [error, setError] = useState<string | null>(null);
  // One key per dialog and selection: a double click or a retry opens the same checkout session.
  const [keySeed] = useState(() => crypto.randomUUID());

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const chosen = eligible.filter((row) => picked.has(row.entitlement_id));
  const currencies = new Set(chosen.map((row) => row.currency_code));
  const total = chosen.reduce((sum, row) => sum + (row.amount_minor ?? 0), 0);
  const allPicked = eligible.length > 0 && chosen.length === eligible.length;

  const toggle = (id: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const close = () => {
    if (!busy) onClose();
  };

  const pay = async () => {
    if (chosen.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const origin = window.location.origin;
      const ids = chosen.map((row) => row.entitlement_id).sort();
      const session = await startBulkExtensionCheckout(
        {
          entitlement_ids: ids,
          success_url: `${origin}${routes.studentAccess}?extended=${ids.length}`,
          cancel_url: `${origin}${routes.studentAccess}`,
        },
        `${keySeed}-${ids.length}-${ids.join("").slice(0, 32)}`,
      );
      redirect.leave(session.checkout_url);
    } catch (cause) {
      setBusy(false);
      if (cause instanceof ApiError && cause.status === 401) {
        // Signed in again over this dialog; the choice stays, and paying is one more press.
        requestSignIn({ title: "سجّل الدخول للمتابعة", surface: "access_extension" });
        return;
      }
      setError(cause instanceof ApiError && cause.status === 409 ? "أحد البرامج المختارة لا يمكن تمديده الآن. حدّث الصفحة وحاول مجدداً." : "تعذّر بدء الدفع. حاول مرة أخرى.");
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      aria-labelledby={titleId}
      className="m-auto max-h-[calc(100svh-1rem)] w-[min(36rem,calc(100vw-1rem))] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-panel border border-line-strong bg-surface p-0 text-fg backdrop:bg-ink/70"
    >
      <div className="flex flex-col gap-5 p-5 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="m-0 text-2xl leading-9 font-bold">
              تمديد عدة برامج معًا
            </h2>
            <p className="m-0 text-fg-muted">اختر البرامج التي تريد تمديدها، وادفع مرة واحدة.</p>
          </div>
          <button type="button" onClick={close} disabled={busy} aria-label="إغلاق" className="ma-btn ma-btn--bare ma-btn--icon size-11 shrink-0">
            <X aria-hidden="true" className="size-5 fill-none" />
          </button>
        </div>

        {list.isPending ? (
          <p role="status" className="m-0 text-fg-muted">
            جارٍ تحميل برامجك…
          </p>
        ) : list.isError ? (
          <p role="alert" className="m-0">
            تعذّر تحميل البرامج القابلة للتمديد.
          </p>
        ) : eligible.length === 0 ? (
          <div role="status" className="ma-alert ma-alert--info m-0">
            <p className="ma-alert__text m-0">لا توجد برامج قابلة للتمديد حالياً.</p>
          </div>
        ) : (
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 flex w-full items-center justify-between gap-3 text-sm">
              <span className="font-bold">برامجك ({eligible.length})</span>
              <button
                type="button"
                className="ma-btn ma-btn--bare ma-btn--sm"
                disabled={busy}
                onClick={() => setPicked(allPicked ? new Set() : new Set(eligible.map((row) => row.entitlement_id)))}
              >
                {allPicked ? "إلغاء تحديد الكل" : "تحديد الكل"}
              </button>
            </legend>
            {eligible.map((row) => {
              const on = picked.has(row.entitlement_id);
              return (
                <label
                  key={row.entitlement_id}
                  className={cn("flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-panel border p-4", on ? "border-accent" : "border-line")}
                >
                  <span className="flex min-w-0 items-start gap-3">
                    <input type="checkbox" className="mt-1" checked={on} onChange={() => toggle(row.entitlement_id)} disabled={busy} />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-bold break-words">{row.title}</span>
                      <span className="text-sm text-fg-muted">
                        {expiryLabel(row)}
                        {row.extended_days ? ` · +${formatCount(row.extended_days, DAY_FORMS)}` : ""}
                      </span>
                    </span>
                  </span>
                  <Money amount={(row.amount_minor ?? 0) / 100} currency={row.currency_code} className="shrink-0 font-bold" />
                </label>
              );
            })}
          </fieldset>
        )}

        {chosen.length > 0 ? (
          <div className="flex items-center justify-between gap-4 rounded-panel bg-fg/5 p-4">
            <span className="flex items-center gap-2 font-bold">
              <CalendarPlus aria-hidden="true" className="size-5 fill-none text-accent" />
              {formatCount(chosen.length, { one: "برنامج واحد", two: "برنامجان", few: "برامج", many: "برنامجاً" })}
            </span>
            {currencies.size === 1 ? <Money amount={total / 100} currency={chosen[0].currency_code} className="text-lg font-bold" /> : null}
          </div>
        ) : null}

        {currencies.size > 1 ? (
          <p role="alert" className="m-0 border-s-4 border-yellow ps-3 text-sm leading-6 font-medium">
            البرامج المختارة بعملات مختلفة؛ مدّدها على دفعتين.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="m-0 border-s-4 border-pink ps-3 text-sm leading-6 font-medium">
            {error}
          </p>
        ) : null}

        {eligible.length > 0 ? (
          <>
            <button
              type="button"
              onClick={() => void pay()}
              disabled={chosen.length === 0 || currencies.size > 1 || busy}
              aria-busy={busy}
              className={cn("ma-btn ma-btn--primary ma-btn--lg ma-btn--block gap-2", busy && "is-loading")}
            >
              <Lock aria-hidden="true" className="size-5 fill-none" />
              {busy ? "جارٍ تجهيز الدفع…" : chosen.length > 1 ? `ادفع مرة واحدة لـ ${chosen.length} برامج` : "ادفع بالبطاقة"}
            </button>
            <p className="m-0 text-sm leading-6 text-fg-muted">دفعة واحدة آمنة عبر Stripe، وتُضاف مدة كل برنامج إلى تاريخ انتهاء وصوله بعد الدفع.</p>
          </>
        ) : null}
      </div>
      <CheckoutRedirectOverlay phase={redirect.checkoutUrl ? "redirecting" : "idle"} checkoutUrl={redirect.checkoutUrl} onCancel={redirect.cancel} />
    </dialog>
  );
}
