"use client";

import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import { useEffect, useState } from "react";

import { Money } from "@/components/shop/money";
import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { orderNumber } from "@/features/orders/model/status";
import { commerceQueries, reconcilePayment, type OrderDetailResponse } from "@/lib/api/commerce";
import { fromMinor } from "@/lib/format";
import { trackCheckout } from "@/lib/observability/behavior";
import { catalogProductHref } from "@/lib/shop/product-links";

import { useStartCheckout } from "./api/use-start-checkout";
import { CheckoutRedirectOverlay } from "./components/checkout-redirect-overlay";
import { canSwitchWay, PayAgain, PayButton } from "./components/pay-again";
import { StopReasons, type StopReason } from "./components/stop-reasons";
import { WhatsappButton } from "./components/whatsapp-button";
import { retireFailedCheckout, usePendingCheckout, type RetryTarget } from "./model/checkout-session";

type Outcome = "cancelled" | "failed";

const UNPAID = new Set(["pending_payment", "payment_failed", "cancelled"]);

/**
 * Back from Stripe or Tamara without paying.
 * - `cancelled`: the buyer left the payment page. Nothing was charged; the order and its Stripe
 *   session stay open, so paying again resumes the same session (same idempotency key). They are asked what
 *   stopped them, and each answer brings what helps.
 * - `failed`: the payment was refused; the next attempt starts a new order, offered another way to pay at once.
 * The redirect is only a hint: the backend re-reads the provider, and a reconcile makes it do so now.
 */
export function CheckoutEndedPage({ outcome, orderId, paymentIntentId }: { outcome: Outcome; orderId?: string; paymentIntentId?: string }) {
  useEffect(() => {
    // Fire and forget; a guest or an expired session simply gets a 401.
    if (paymentIntentId) reconcilePayment(paymentIntentId).catch(() => undefined);
  }, [paymentIntentId]);

  useEffect(() => {
    if (!orderId) return;
    if (outcome === "failed") retireFailedCheckout(orderId);
    trackCheckout("payment_settled", { order_id: orderId, status: outcome });
  }, [orderId, outcome]);

  const pending = usePendingCheckout();
  const order = useQuery({ ...commerceQueries.order(orderId ?? ""), enabled: Boolean(orderId), retry: 1 });

  return (
    <div className="mx-auto flex w-full max-w-[40rem] flex-col items-start gap-6 rounded-panel border border-line bg-surface p-5 sm:p-8">
      {order.isLoading ? (
        <div role="status" className="flex w-full flex-col gap-4">
          <span className="sr-only">جارٍ تحميل طلبك…</span>
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-12" />
        </div>
      ) : order.data ? (
        <LeftOrder outcome={outcome} order={order.data} target={pending?.orderId === orderId ? pending?.target : undefined} />
      ) : (
        // Signed out, or an old link: nothing to say about the order itself.
        <>
          <p className="m-0 leading-7">لم يُخصم أي مبلغ. يمكنك إتمام الدفع متى شئت.</p>
          <div className="ma-cluster">
            <ButtonLink href={routes.cart} variant="primary">
              العودة إلى السلة
            </ButtonLink>
            <WhatsappButton message="مرحبًا، لم يكتمل دفع طلبي وأحتاج إلى مساعدة." />
          </div>
        </>
      )}
    </div>
  );
}

/** Where to buy it again when this tab doesn't remember the checkout. */
function buyHref(order: OrderDetailResponse): Route {
  const lines = (order.lines ?? []).filter((line, index, all) => all.findIndex((other) => other.product_id === line.product_id) === index);
  const [line] = lines;
  if (lines.length !== 1 || !line?.slug) return routes.cart;
  return line.product_type === "subscription" ? routes.subscription(line.slug) : (catalogProductHref(line.slug, line.product_type ?? "") as Route);
}

function LeftOrder({ outcome, order, target }: { outcome: Outcome; order: OrderDetailResponse; target?: RetryTarget }) {
  const checkout = useStartCheckout();
  const [reason, setReason] = useState<StopReason | null>(null);

  if (!UNPAID.has(order.status)) {
    return (
      <>
        <p className="m-0 text-lg leading-8 font-bold">تم دفع هذا الطلب.</p>
        <ButtonLink href={routes.studentOrder(order.order_id)} variant="primary">
          عرض الطلب
        </ButtonLink>
      </>
    );
  }

  const title = order.lines?.[0]?.title ?? "طلبك";
  const more = new Set((order.lines ?? []).map((line) => line.product_id)).size - 1;
  const byTamara = order.payment_provider === "tamara";
  const declined = outcome === "failed" || (order.transactions ?? []).some((transaction) => transaction.failure_code);
  const whatsapp = (
    <WhatsappButton
      message={`مرحبًا، ${declined ? "رُفض دفع" : "لم أكمل دفع"} طلبي رقم ${orderNumber(order.order_id)} («${title}») وأحتاج إلى مساعدة.`}
    />
  );
  const buyAgain = (
    <ButtonLink href={buyHref(order)} variant="primary" size="lg" block>
      {target ? "شاهد كل طرق الدفع" : "عد إلى الدفع"}
    </ButtonLink>
  );
  const payAnotherWay = (first: "card" | "tamara") => (target && canSwitchWay(target) ? <PayAgain target={target} order={order} first={first} checkout={checkout} /> : buyAgain);

  return (
    <>
      <div className="flex w-full min-w-0 items-baseline justify-between gap-4 border-b border-line pb-4">
        <span className="min-w-0 leading-7 font-bold">
          {title}
          {more > 0 ? <span className="font-medium text-fg-muted"> و{more === 1 ? "منتج آخر" : `${more} غيره`}</span> : null}
        </span>
        <Money amount={fromMinor(order.amount_minor)} currency={order.currency_code} className="shrink-0 font-bold" />
      </div>

      {declined ? (
        <>
          <p className="m-0 max-w-[56ch] leading-7">
            {byTamara
              ? "لم توافق تمارا على هذه الدفعة، ولم يُخصم أي مبلغ. القرار من تمارا وحدها، ويمكنك إتمام الشراء بالبطاقة الآن."
              : "رفض البنك هذه الدفعة، ولم يُخصم أي مبلغ. جرّب بطاقة أخرى أو طريقة دفع مختلفة."}
          </p>
          {payAnotherWay(byTamara ? "card" : "tamara")}
          {whatsapp}
        </>
      ) : (
        <>
          <p className="m-0 leading-7">طلبك محفوظ، ولم يُخصم أي مبلغ.</p>
          {/* The answers about paying bring a pay button of their own. */}
          {reason === "price" || reason === "payment" ? null : target ? (
            <div className="flex w-full flex-col gap-4">
              <PayButton checkout={checkout} onPay={() => void checkout.start(target)}>
                أكمل الدفع
              </PayButton>
            </div>
          ) : (
            buyAgain
          )}
          <StopReasons
            orderId={order.order_id}
            reason={reason}
            onReason={(next) => {
              checkout.clearError();
              setReason(next);
            }}
            payAnotherWay={payAnotherWay(reason === "price" || !byTamara ? "tamara" : "card")}
            refundable={(order.lines ?? []).some((line) => !["consultation", "ai_points"].includes(line.product_type ?? ""))}
            whatsapp={whatsapp}
          />
        </>
      )}
      <CheckoutRedirectOverlay phase={checkout.phase} checkoutUrl={checkout.checkoutUrl} onCancel={checkout.cancel} />
    </>
  );
}
