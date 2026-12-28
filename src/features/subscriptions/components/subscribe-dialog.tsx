"use client";

import { useId, useState, type ReactNode } from "react";

import { PaymentMethodPicker } from "@/features/cart/components/payment-method-picker";
import { TamaraWidget } from "@/features/cart/components/tamara-widget";
import { usePaymentChoice } from "@/features/cart/components/use-payment-choice";
import type { useStartCheckout } from "@/features/checkout/api/use-start-checkout";
import { CheckoutRedirectOverlay } from "@/features/checkout/components/checkout-redirect-overlay";
import { PayAction, paymentNote, PayWindow, SummaryRow, type PayTab } from "@/features/checkout/components/pay-window";
import { InstallmentsConsent, InstallmentsHint, InstallmentsPanel, InstallmentsTotal } from "@/features/installments/components/installments-panel";
import { useInstallments } from "@/features/installments/model/use-installments";
import { cn } from "@/lib/cn";
import { formatDate, formatMoney, fromMinor } from "@/lib/format";

import { yearsText, type Interval, type PlanVM } from "../model/plans";
import { PlanCoupon, usePlanCoupon } from "./plan-coupon";

/** Renews by itself, or paid once for this many years. */
type Term = "renewing" | number;

type SubscribeDialogProps = {
  plan: Pick<PlanVM, "id" | "slug" | "title" | "amount">;
  /** The years that can be paid at once, fewest first. */
  years: readonly number[];
  checkout: ReturnType<typeof useStartCheckout>;
  onClose: () => void;
  /** An internal page the success page sends the student to once the subscription is active. */
  returnTo?: string | null;
} & (
  | { /** A new subscription, which can also renew by itself this often. */ interval: Interval; renews?: undefined }
  | { interval?: undefined; /** Adding years to a subscription the student has; `paidUntil` is null when its time already ended. */ renews: { subscriptionId: string; paidUntil: string | null } }
);

/**
 * «اشترك الآن»: renew by card until cancelled, pay one or more years once (card or Tamara), or split one year into
 * monthly payments in the second tab. Also adds years from "my subscription", which are always paid at once.
 */
export function SubscribeDialog({ plan, years: options, interval, checkout, onClose, renews, returnTo }: SubscribeDialogProps) {
  const [term, setTerm] = useState<Term>(renews ? (options[0] ?? 1) : "renewing");
  const [tab, setTab] = useState<PayTab>("now");
  const years = term === "renewing" ? undefined : term;
  const coupon = usePlanCoupon(plan, { beforePaying: true, always: true, years });
  const quote = coupon.quote.data;
  // Only a payment made once can go through Tamara, which can't charge again by itself.
  const payment = usePaymentChoice(quote && years ? { amount: Number(quote.total), currency: quote.currency_code } : undefined);
  // One year of an annual plan. Years added to a subscription are paid at once.
  const installments = useInstallments({ of: { planId: plan.id }, itemKey: plan.id, couponCode: coupon.appliedCode, enabled: interval === "year" });
  const direct = tab === "installments" && installments.offered;
  const firstPayment = installments.option?.payments[0];
  const tamara = !direct && payment.payment.provider === "tamara";
  const money = (amount: string | number, currency = quote?.currency_code) => (
    <bdi dir="ltr" className="tabular-nums">
      {formatMoney(Number(amount), currency)}
    </bdi>
  );
  const every = interval === "month" ? "كل شهر" : "كل سنة";

  const pay = () => {
    if (direct) {
      const target = installments.target(returnTo);
      // A changed price or text is read again, and the box is empty then.
      if (target) void checkout.start(target).then(installments.refresh);
      return;
    }
    void checkout.start({
      mode: "subscription",
      planId: plan.id,
      ...(years ? { prepaidYears: years, renews: renews?.subscriptionId, payment: payment.payment } : {}),
      couponCode: coupon.appliedCode,
      returnTo,
    });
  };

  return (
    <PayWindow
      title={renews ? "جدّد اشتراكك" : "أكمل الاشتراك"}
      subject={plan.title}
      busy={checkout.busy}
      onClose={onClose}
      tabs={
        installments.offered
          ? {
              active: tab,
              onChange: (next) => {
                checkout.clearError();
                setTab(next);
              },
              now: <>{money(plan.amount, undefined)} للسنة</>,
              installments: <InstallmentsHint state={installments} />,
            }
          : undefined
      }
      summary={
        <>
          <h3 className="m-0 text-base font-bold">ملخّص الاشتراك</h3>
          {quote ? <SummaryRow label={direct || !years ? "سعر الباقة" : yearsText(years)}>{money(direct ? plan.amount : quote.subtotal)}</SummaryRow> : null}
          {!direct && quote && Number(quote.discount) > 0 ? <SummaryRow label="الخصم">{money(-Number(quote.discount))}</SummaryRow> : null}
          {!direct && quote && Number(quote.tax) > 0 ? <SummaryRow label="ضريبة القيمة المضافة">{money(quote.tax)}</SummaryRow> : null}
          <PlanCoupon state={coupon} />
          {direct ? (
            <InstallmentsTotal state={installments} />
          ) : (
            <div aria-live="polite" className="flex flex-col gap-2">
              <SummaryRow label={years ? `الإجمالي (${yearsText(years)})` : "تدفع اليوم"} strong>
                {quote ? money(quote.total) : <span className="text-sm font-medium text-fg-muted">{coupon.quote.isError ? "—" : "جارٍ الحساب…"}</span>}
              </SummaryRow>
              {quote && !years ? (
                <p className="m-0 text-sm leading-6 text-fg-muted">
                  ثم {money(quote.renewal_total)} {every} حتى توقف التجديد.
                </p>
              ) : null}
            </div>
          )}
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
        </>
      }
      action={
        <>
          {direct ? <InstallmentsConsent state={installments} /> : null}
          <PayAction
            error={checkout.error}
            busy={checkout.busy}
            disabled={!quote || coupon.quote.isFetching || (direct ? !installments.ready : payment.incomplete)}
            onPay={pay}
            note={paymentNote(direct ? "installments" : tamara ? "tamara" : "card", payment.market?.currencyAr)}
          >
            {direct ? (
              <>ادفع القسط الأول {firstPayment ? money(fromMinor(firstPayment.amount_minor), installments.quote?.currency_code ?? undefined) : null}</>
            ) : tamara ? (
              "ادفع بالتقسيط مع تمارا"
            ) : (
              <>ادفع بالبطاقة {quote ? <>· {money(quote.total)}</> : null}</>
            )}
          </PayAction>
        </>
      }
      overlay={<CheckoutRedirectOverlay phase={checkout.phase} checkoutUrl={checkout.checkoutUrl} onCancel={checkout.cancel} preparingText="جارٍ تجهيز اشتراكك…" />}
    >
      {direct ? (
        <InstallmentsPanel state={installments} about="سنة واحدة من الاشتراك، دون تجديد تلقائي." />
      ) : (
        <>
          {renews ? (
            <p className="m-0 leading-7 text-fg-muted">
              ادفع المدة التي تختارها مرة واحدة، دون تجديد تلقائي.
              {renews.paidUntil ? ` تُضاف المدة الجديدة بعد ${formatDate(renews.paidUntil)}، فلا تخسر أي يوم مدفوع.` : ""}
            </p>
          ) : null}
          <TermChoice
            term={term}
            disabled={checkout.busy}
            onChange={(next) => {
              checkout.clearError();
              setTerm(next);
            }}
            renewing={interval ? { price: money(plan.amount, undefined), every } : null}
            years={options}
          />
          <PaymentMethodPicker
            method={payment.method}
            onMethodChange={(method) => {
              checkout.clearError();
              payment.setMethod(method);
            }}
            tamara={payment.tamara}
            tamaraBlocked={years ? null : options.length > 0 ? "تمارا لا تدعم التجديد التلقائي. اختر مدة تُدفع مرة واحدة لتدفع بها." : "تمارا لا تدعم التجديد التلقائي."}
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
          />
        </>
      )}
    </PayWindow>
  );
}

/** How long to subscribe for: a card each, with what happens at the end. */
function TermChoice({
  term,
  onChange,
  disabled,
  renewing,
  years,
}: {
  term: Term;
  onChange: (term: Term) => void;
  disabled: boolean;
  renewing: { price: ReactNode; every: string } | null;
  years: readonly number[];
}) {
  const name = useId();
  const card = (value: Term, label: string, text: ReactNode) => (
    <label
      key={value}
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-panel border-2 p-4 transition-colors",
        value === term ? "border-accent bg-accent/10" : "border-line hover:border-line-strong",
        value === "renewing" && "sm:col-span-full",
      )}
    >
      <input
        type="radio"
        name={name}
        checked={value === term}
        onChange={() => onChange(value)}
        aria-describedby={`${name}-${value}`}
        aria-label={label}
        className="mt-1.5 size-4 shrink-0 cursor-pointer accent-[var(--accent)]"
      />
      <span className="flex min-w-0 flex-col">
        <span className="font-bold">{label}</span>
        <span id={`${name}-${value}`} className="text-sm leading-6 text-fg-muted">
          {text}
        </span>
      </span>
    </label>
  );
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0" disabled={disabled}>
      <legend className="mb-3 p-0 text-base font-bold">مدة الاشتراك</legend>
      <div className={cn("grid gap-3", years.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
        {renewing ? (
          card(
            "renewing",
            "تجديد تلقائي",
            <>
              {renewing.price} {renewing.every} بالبطاقة، وتوقفه متى شئت.
              <span className="mt-1 block font-medium text-fg">ملاحظة: هذا الخيار لا يدعم الدفع عبر تمارا.</span>
            </>,
          )
        ) : null}
        {years.map((value) => card(value, yearsText(value), "دفعة واحدة، دون تجديد."))}
      </div>
    </fieldset>
  );
}
