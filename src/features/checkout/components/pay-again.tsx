"use client";

import { Lock } from "lucide-react";

import { Money } from "@/components/shop/money";
import { PaymentMethodPicker } from "@/features/cart/components/payment-method-picker";
import { TamaraWidget } from "@/features/cart/components/tamara-widget";
import { usePaymentChoice } from "@/features/cart/components/use-payment-choice";
import { CHECKOUT_CURRENCY, type OrderDetailResponse } from "@/lib/api/commerce";
import { cn } from "@/lib/cn";
import { fromMinor } from "@/lib/format";
import type { PaymentMethodId } from "@/lib/shop/contract";

import type { CheckoutPayment, useStartCheckout } from "../api/use-start-checkout";
import type { RetryTarget } from "../model/checkout-session";

type Checkout = ReturnType<typeof useStartCheckout>;

/** Bought in one payment, which a card can also be charged in riyals or dirhams. */
const isOneTime = (target: RetryTarget) => target.mode === "cart" || target.mode === "product" || target.mode === "diploma";

/** Tamara takes one payment: not a plan that renews by itself, nor a plan given as a gift. */
export function canSwitchWay(target: RetryTarget): boolean {
  if (target.mode === "subscription") return Boolean(target.prepaidYears);
  return target.mode !== "gift" || "kind" in target.item;
}

/**
 * Pays for the same order again without going back to its page: the ways to pay, starting on `first`, and one button.
 * By card an order made in riyals or dirhams keeps its exact amount.
 */
export function PayAgain({ target, order, first, checkout }: { target: RetryTarget; order: OrderDetailResponse; first: PaymentMethodId; checkout: Checkout }) {
  const oneTime = isOneTime(target);
  const amount = fromMinor(order.amount_minor);
  const inDollars = order.currency_code === CHECKOUT_CURRENCY ? amount : (order.amount_usd ?? null);
  const choice = usePaymentChoice(inDollars !== null ? { amount: inDollars, currency: CHECKOUT_CURRENCY } : undefined, { oneTime, first });
  const cardLocal = oneTime && order.currency_code !== CHECKOUT_CURRENCY ? { amount, currency: order.currency_code } : choice.cardLocal;
  const tamara = choice.method === "tamara";
  const payment: CheckoutPayment = tamara ? choice.payment : { provider: "stripe", ...(cardLocal ? { payCurrency: cardLocal.currency } : {}) };

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <PaymentMethodPicker
        method={choice.method}
        onMethodChange={(method) => {
          checkout.clearError();
          choice.setMethod(method);
        }}
        disabled={checkout.busy}
        tamara={choice.tamara}
        markets={choice.markets}
        market={choice.market}
        onCountryChange={(code) => {
          checkout.clearError();
          choice.setCountry(code);
        }}
        optionsStale={choice.optionsStale}
        phone={choice.phone}
        onPhoneChange={choice.setPhone}
        phoneError={choice.phoneError}
      />
      {tamara && choice.widgetOptions ? <TamaraWidget options={choice.widgetOptions} placement="cart" /> : null}
      <PayButton checkout={checkout} disabled={choice.incomplete} onPay={() => void checkout.start({ ...target, payment })}>
        {tamara ? (
          "ادفع بالتقسيط مع تمارا"
        ) : (
          <>
            ادفع بالبطاقة{" "}
            {cardLocal ? (
              <>
                · <Money {...cardLocal} />
              </>
            ) : inDollars !== null ? (
              <>
                · <Money amount={inDollars} currency={CHECKOUT_CURRENCY} />
              </>
            ) : null}
          </>
        )}
      </PayButton>
    </div>
  );
}

/** One pay button with the error of the last press above it. */
export function PayButton({ checkout, disabled = false, onPay, children }: { checkout: Checkout; disabled?: boolean; onPay: () => void; children: React.ReactNode }) {
  return (
    <>
      {checkout.error ? (
        <p role="alert" className="m-0 border-s-4 border-pink ps-3 text-sm leading-6 font-medium">
          {checkout.error}
        </p>
      ) : null}
      <button
        type="button"
        onClick={onPay}
        disabled={checkout.busy || disabled}
        aria-busy={checkout.busy}
        className={cn("ma-btn ma-btn--primary ma-btn--lg ma-btn--block gap-2", checkout.busy && "is-loading")}
      >
        <Lock aria-hidden="true" className="size-5 fill-none" />
        <span>{checkout.busy ? "جارٍ تجهيز الدفع…" : children}</span>
      </button>
    </>
  );
}
