"use client";

import { useState } from "react";

import { CardWayRow, TamaraWayRow } from "@/features/cart/components/payment-method-picker";
import { TamaraWidget } from "@/features/cart/components/tamara-widget";
import { usePaymentChoice } from "@/features/cart/components/use-payment-choice";
import type { useStartCheckout } from "@/features/checkout/api/use-start-checkout";
import { CheckoutRedirectOverlay } from "@/features/checkout/components/checkout-redirect-overlay";
import { ChoiceChips, PayWayRow, PayWays, type PayWay } from "@/features/checkout/components/pay-ways";
import { PayAction, PayWindow, SummaryRow } from "@/features/checkout/components/pay-window";
import { InstallmentsConsent, InstallmentsHint, InstallmentsPanel, InstallmentsTotal } from "@/features/installments/components/installments-panel";
import { useInstallments } from "@/features/installments/model/use-installments";
import { CheckoutWhatsapp, useCheckoutWhatsapp } from "@/features/whatsapp/checkout-whatsapp";
import { formatDate, formatMoney, fromMinor } from "@/lib/format";

import { yearsText, type Interval, type PlanVM } from "../model/plans";
import { PlanCoupon, usePlanCoupon } from "./plan-coupon";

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
 * «اشترك الآن», on one page: a list of ways to pay, each opening its own choices. By card the plan renews by
 * itself, or is paid once for one or more years behind a link; Tamara is paid once, so choosing it asks for the
 * years; an annual plan can also be split into the academy's monthly payments. Also adds years from
 * "my subscription", which are always paid at once.
 */
export function SubscribeDialog({ plan, years: options, interval, checkout, onClose, renews, returnTo }: SubscribeDialogProps) {
  const [way, setWay] = useState<PayWay>("card");
  // By card: null renews by itself, a number is that many years paid once. Added years are always paid once.
  const [cardYears, setCardYears] = useState<number | null>(renews ? (options[0] ?? 1) : null);
  const [tamaraYears, setTamaraYears] = useState<number>(options[0] ?? 1);
  const direct = way === "installments";
  const tamara = way === "tamara";
  const years = tamara ? tamaraYears : way === "card" ? (cardYears ?? undefined) : undefined;
  const coupon = usePlanCoupon(plan, { beforePaying: true, always: true, years });
  const quote = coupon.quote.data;
  // Only a payment made once can go through Tamara, which can't charge again by itself.
  const payment = usePaymentChoice(quote && years ? { amount: Number(quote.total), currency: quote.currency_code } : undefined);
  // One year of an annual plan. Years added to a subscription are paid at once.
  const installments = useInstallments({ of: { planId: plan.id }, itemKey: plan.id, couponCode: coupon.appliedCode, enabled: interval === "year" });
  // The offer can be withdrawn once the backend answers: its row goes, and the choice goes back to the card.
  if (direct && !installments.offered) setWay("card");
  const firstPayment = installments.option?.payments[0];
  const whatsapp = useCheckoutWhatsapp("optional");
  const money = (amount: string | number, currency = quote?.currency_code) => (
    <bdi dir="ltr" className="tabular-nums">
      {formatMoney(Number(amount), currency)}
    </bdi>
  );
  const every = interval === "month" ? "كل شهر" : "كل سنة";
  const yearChips = options.map((value) => ({ value, label: yearsText(value), name: yearsText(value) }));

  const choose = (next: PayWay) => {
    checkout.clearError();
    setWay(next);
    if (next !== "installments") payment.setMethod(next);
  };

  const pay = () => {
    whatsapp.save();
    if (direct) {
      const target = installments.target(returnTo);
      // A changed price or text is read again, and the box is empty then.
      if (target) void checkout.start(target).then(installments.refresh);
      return;
    }
    void checkout.start({
      mode: "subscription",
      planId: plan.id,
      // The provider follows the chosen row, never what was chosen before it.
      ...(years ? { prepaidYears: years, renews: renews?.subscriptionId, payment: tamara ? payment.payment : ({ provider: "stripe" } as const) } : {}),
      couponCode: coupon.appliedCode,
      returnTo,
    });
  };

  const discounted = quote && Number(quote.discount) > 0;

  return (
    <PayWindow
      title={renews ? "جدّد اشتراكك" : "أكمل الاشتراك"}
      subject={plan.title}
      busy={checkout.busy}
      onClose={onClose}
      summary={
        <>
          {direct ? (
            <InstallmentsTotal state={installments} />
          ) : (
            <div aria-live="polite" className="flex flex-col gap-1">
              <SummaryRow label={years ? `الإجمالي (${yearsText(years)})` : "تدفع اليوم"} strong>
                {quote ? (
                  <span className="flex items-baseline gap-2">
                    {discounted ? <s className="text-base font-medium text-fg-muted">{money(quote.subtotal)}</s> : null}
                    {money(quote.total)}
                  </span>
                ) : (
                  <span className="text-sm font-medium text-fg-muted">{coupon.quote.isError ? "—" : "جارٍ الحساب…"}</span>
                )}
              </SummaryRow>
              {quote ? (
                <p className="m-0 text-sm leading-6 text-fg-muted">
                  {years ? (
                    <>دفعة واحدة، دون تجديد تلقائي.{renews?.paidUntil ? ` تبدأ بعد ${formatDate(renews.paidUntil)}.` : ""}</>
                  ) : (
                    <>
                      ثم {money(quote.renewal_total)} {every}، وتلغيه متى شئت.
                    </>
                  )}
                  {Number(quote.tax) > 0 ? <> يشمل ضريبة القيمة المضافة {money(quote.tax)}.</> : null}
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
          {/* Also with installments: their price follows the code, and the discount is in their currency. */}
          <PlanCoupon
            state={coupon}
            compact
            oneTime={direct}
            discount={direct ? (installments.quote && !installments.stale ? money(fromMinor(installments.quote.discount_amount_minor), installments.quote.currency_code ?? undefined) : "…") : undefined}
          />
          {/* As in the pay dialog: Tamara's widget sits under the price, and loads only once Tamara is chosen. */}
          {tamara && payment.method === "tamara" && payment.widgetOptions ? <TamaraWidget options={payment.widgetOptions} placement="cart" /> : null}
        </>
      }
      action={
        <>
          {direct ? <InstallmentsConsent state={installments} /> : null}
          <PayAction
            error={checkout.error}
            busy={checkout.busy}
            // Tamara chosen but not ready (still answering, or refused this amount) must never fall through to a card payment.
            disabled={!quote || coupon.quote.isFetching || (direct ? !installments.ready : tamara ? payment.method !== "tamara" || payment.incomplete : false)}
            onPay={pay}
            way={way}
            subject={plan.title}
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
      <PayWays value={way} onChange={choose} disabled={checkout.busy}>
        <CardWayRow>
          {renews ? (
            options.length > 1 ? (
              <ChoiceChips label="مدة الاشتراك" options={yearChips} value={cardYears} onChange={setCardYears} />
            ) : null
          ) : options.length === 0 ? null : cardYears === null ? (
            <button type="button" className="ma-link min-h-9 self-start text-sm font-semibold" onClick={() => setCardYears(options[0] ?? 1)}>
              أو ادفع مرة واحدة دون تجديد
            </button>
          ) : (
            <>
              <ChoiceChips label="مدة الاشتراك" options={yearChips} value={cardYears} onChange={setCardYears} />
              <button type="button" className="ma-link min-h-9 self-start text-sm font-semibold" onClick={() => setCardYears(null)}>
                العودة إلى التجديد التلقائي
              </button>
            </>
          )}
        </CardWayRow>
        {/* Tamara pays once: without years to pay at once (a monthly plan) it isn't a way to pay at all. */}
        {options.length > 0 ? (
          <TamaraWayRow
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
            priced={false}
          >
            <ChoiceChips label="مدة الاشتراك" options={yearChips} value={tamaraYears} onChange={setTamaraYears} />
          </TamaraWayRow>
        ) : null}
        {installments.offered ? (
          <PayWayRow
            way="installments"
            label="تقسيط شهري"
            name="تقسيط شهري"
            note="بلا فوائد ولا رسوم"
            end={
              <span className="text-sm font-bold">
                <InstallmentsHint state={installments} />
              </span>
            }
          >
            <InstallmentsPanel state={installments} about="سنة واحدة من الاشتراك، دون تجديد تلقائي." />
          </PayWayRow>
        ) : null}
      </PayWays>
      <CheckoutWhatsapp state={whatsapp} lead={direct ? "نذكّرك على واتساب بموعد كل قسط، ونخبرك إن تعذّر سحبه." : "نخبرك على واتساب قبل انتهاء اشتراكك، أو إن تعذّر تجديده."} disabled={checkout.busy} />
    </PayWindow>
  );
}
