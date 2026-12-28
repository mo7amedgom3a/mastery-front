"use client";

import { Lock, ShieldCheck, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { PaymentMethodPicker } from "@/features/cart/components/payment-method-picker";
import { TamaraWidget } from "@/features/cart/components/tamara-widget";
import { usePaymentChoice } from "@/features/cart/components/use-payment-choice";
import type { useStartCheckout } from "@/features/checkout/api/use-start-checkout";
import { CheckoutRedirectOverlay } from "@/features/checkout/components/checkout-redirect-overlay";
import { InstallmentChoice } from "@/features/installments/components/installment-choice";
import { useInstallments } from "@/features/installments/model/use-installments";
import { cn } from "@/lib/cn";
import { formatDate, formatMoney, fromMinor } from "@/lib/format";

import { yearsText, type PlanVM } from "../model/plans";
import { PlanCoupon, usePlanCoupon } from "./plan-coupon";

type PrepaidDialogProps = {
  plan: Pick<PlanVM, "id" | "slug" | "title" | "amount">;
  /** The years that can be paid at once, fewest first. */
  years: readonly number[];
  checkout: ReturnType<typeof useStartCheckout>;
  onClose: () => void;
  /** Adding years to a subscription the student has; `paidUntil` is null when its time already ended. */
  renews?: { subscriptionId: string; paidUntil: string | null };
  /** An internal page the success page sends the student to once the subscription is active. */
  returnTo?: string | null;
};

/**
 * An annual plan paid once for one or more years, by card or Tamara, with no automatic renewal: a new
 * subscription from the plan page, or more years added from "my subscription".
 */
export function PrepaidDialog({ plan, years: options, checkout, onClose, renews, returnTo }: PrepaidDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const yearsName = useId();
  const [years, setYears] = useState(options[0] ?? 1);
  const coupon = usePlanCoupon(plan, { beforePaying: true, years });
  const quote = coupon.quote.data;
  const total = quote ? Number(quote.total) : null;
  const payment = usePaymentChoice(quote && total !== null ? { amount: total, currency: quote.currency_code } : undefined);
  // One year can also be split into monthly card payments. Years added to a subscription are paid at once.
  const installments = useInstallments({ of: { planId: plan.id }, itemKey: plan.id, couponCode: coupon.appliedCode, enabled: !renews });
  const direct = installments.selected && years === 1;
  const firstPayment = installments.option?.payments[0];
  const tamara = !direct && payment.payment.provider === "tamara";
  const money = (amount: string | number) => <bdi dir="ltr">{formatMoney(Number(amount), quote?.currency_code)}</bdi>;

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  // Nothing closes the dialog while the order is being prepared: the redirect follows.
  const close = () => {
    if (!checkout.busy) onClose();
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
      className="m-auto max-h-[calc(100svh-1rem)] w-[min(30rem,calc(100vw-1rem))] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-panel border border-line-strong bg-surface p-0 text-start text-fg backdrop:bg-ink/70"
    >
      <div className="flex flex-col gap-5 p-5 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="m-0 text-2xl leading-9 font-bold">
            {renews ? "جدّد اشتراكك" : "ادفع اشتراكك مقدماً"}
          </h2>
          <button type="button" onClick={close} disabled={checkout.busy} aria-label="إغلاق" className="ma-btn ma-btn--bare ma-btn--icon size-11 shrink-0">
            <X aria-hidden="true" className="size-5 fill-none" />
          </button>
        </div>

        <p className="m-0 leading-7 text-fg-muted">
          <span className="font-bold text-fg">{plan.title}</span>. ادفع المدة التي تختارها مقدماً، دون تجديد تلقائي. نذكّرك قبل انتهاء الاشتراك.
          {renews?.paidUntil ? ` تُضاف المدة الجديدة بعد ${formatDate(renews.paidUntil)}، فلا تخسر أي يوم مدفوع.` : ""}
        </p>

        <fieldset className="m-0 min-w-0 border-0 p-0" disabled={checkout.busy}>
          <legend className="mb-3 p-0 text-base font-bold">مدة الاشتراك</legend>
          <div className="flex flex-wrap gap-2">
            {options.map((value) => (
              <label
                key={value}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-2 rounded-panel border px-4 font-bold transition-colors",
                  value === years ? "border-accent bg-accent/10" : "border-line",
                )}
              >
                <input
                  type="radio"
                  name={yearsName}
                  value={value}
                  checked={value === years}
                  onChange={() => {
                    checkout.clearError();
                    setYears(value);
                  }}
                  className="size-4 cursor-pointer accent-[var(--accent)]"
                />
                {yearsText(value)}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col gap-3 border-b border-line-strong pb-5">
          <PlanCoupon state={coupon} />
          {quote && Number(quote.tax) > 0 ? (
            <p className="m-0 flex items-baseline justify-between gap-4 text-sm text-fg-muted">
              <span>ضريبة القيمة المضافة</span>
              {money(quote.tax)}
            </p>
          ) : null}
          <div className="flex items-baseline justify-between gap-4" aria-live="polite">
            <p className="m-0 font-bold">الإجمالي ({yearsText(years)})</p>
            {quote ? (
              <span className="flex shrink-0 flex-wrap items-baseline justify-end gap-x-2">
                {Number(quote.discount) > 0 ? <del className="text-sm text-fg-muted">{money(quote.subtotal)}</del> : null}
                <span className="text-xl font-bold">{money(quote.total)}</span>
              </span>
            ) : (
              <span className="text-sm text-fg-muted">{coupon.quote.isError ? "—" : "جارٍ الحساب…"}</span>
            )}
          </div>
          {coupon.quote.isError ? (
            <p role="alert" className="m-0 flex flex-wrap items-center gap-2 text-sm leading-6">
              تعذّر حساب السعر الآن.
              <button type="button" className="ma-btn ma-btn--soft ma-btn--sm" onClick={() => void coupon.quote.refetch()}>
                أعد المحاولة
              </button>
            </p>
          ) : null}
          {/* As in the pay dialog: Tamara's widget sits under the price, and loads only once Tamara is chosen. */}
          {tamara && payment.widgetOptions ? <TamaraWidget options={payment.widgetOptions} placement="cart" /> : null}
        </div>

        <PaymentMethodPicker
          method={direct ? null : payment.method}
          onMethodChange={(method) => {
            checkout.clearError();
            installments.leave();
            payment.setMethod(method);
          }}
          tamara={payment.tamara}
          markets={payment.markets}
          market={payment.market}
          onCountryChange={(code) => {
            checkout.clearError();
            payment.setCountry(code);
          }}
          optionsStale={payment.optionsStale}
          phone={payment.phone}
          onPhoneChange={payment.setPhone}
          phoneError={payment.phoneError}
          disabled={checkout.busy}
          extra={(name) => (
            <InstallmentChoice state={installments} name={name} unavailable={years > 1 ? "التقسيط المباشر لاشتراك سنة واحدة. اختر سنة واحدة لتستخدمه." : null} />
          )}
        />

        <div className="flex flex-col gap-3">
          {checkout.error ? (
            <p role="alert" className="m-0 border-s-4 border-pink ps-3 text-sm leading-6 font-medium">
              {checkout.error}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => {
              if (direct) {
                const target = installments.target(returnTo);
                // A changed price or text is read again, and the box is empty then.
                if (target) void checkout.start(target).then(installments.refresh);
                return;
              }
              void checkout.start({
                mode: "subscription",
                planId: plan.id,
                prepaidYears: years,
                renews: renews?.subscriptionId,
                payment: payment.payment,
                couponCode: coupon.appliedCode,
                returnTo,
              });
            }}
            disabled={checkout.busy || !quote || coupon.quote.isFetching || (direct ? !installments.ready : payment.incomplete)}
            aria-busy={checkout.busy}
            className={cn("ma-btn ma-btn--primary ma-btn--lg ma-btn--block gap-2", checkout.busy && "is-loading")}
          >
            <Lock aria-hidden="true" className="size-5 fill-none" />
            {checkout.busy ? "جارٍ تجهيز الدفع…" : direct ? "ادفع القسط الأول" : tamara ? "ادفع بالتقسيط مع تمارا" : "ادفع بالبطاقة"}
            {!checkout.busy && direct && firstPayment ? (
              <bdi dir="ltr">{formatMoney(fromMinor(firstPayment.amount_minor), installments.quote?.currency_code ?? undefined)}</bdi>
            ) : null}
            {!checkout.busy && !direct && !tamara && quote ? <> · {money(quote.total)}</> : null}
          </button>
          <p className="m-0 flex items-start gap-2 text-sm leading-6 text-fg-muted">
            <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 fill-none" />
            {tamara
              ? `ستنتقل إلى صفحة تمارا الآمنة لاختيار خطتك وإتمام الدفع ب${payment.market?.currencyAr ?? "عملة بلدك"}.`
              : direct
                ? "تدفع القسط الأول في صفحة Stripe الآمنة، وتُحفظ بطاقتك لدى Stripe لسحب بقية الأقساط. لا نرى بياناتها."
                : "تتم عملية الدفع في صفحة Stripe الآمنة. لا نحفظ بيانات بطاقتك ولا نخصم منها مرة أخرى."}
          </p>
        </div>
      </div>
      {/* Inside the dialog: a modal dialog sits above everything else on the page. */}
      <CheckoutRedirectOverlay phase={checkout.phase} checkoutUrl={checkout.checkoutUrl} onCancel={checkout.cancel} preparingText="جارٍ تجهيز اشتراكك…" />
    </dialog>
  );
}
