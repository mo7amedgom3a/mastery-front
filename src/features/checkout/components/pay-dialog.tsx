"use client";

import { Lock, ShieldCheck, X } from "lucide-react";
import { QueryClientContext } from "@tanstack/react-query";
import { useContext, useEffect, useId, useRef, useState } from "react";

import { QueryProvider } from "@/components/providers/query-provider";
import { Money } from "@/components/shop/money";
import { CartLineAddons } from "@/features/cart/components/cart-line-addons";
import { PaymentMethodPicker } from "@/features/cart/components/payment-method-picker";
import { EMPTY_SHIPPING, shippingAddress, ShippingAddressForm, type ShippingDraft } from "@/features/cart/components/shipping-address-form";
import { TamaraWidget } from "@/features/cart/components/tamara-widget";
import { usePaymentChoice } from "@/features/cart/components/use-payment-choice";
import { CHECKOUT_CURRENCY } from "@/lib/api/commerce";
import { GiftSummary } from "@/features/gifts/components/gift-summary";
import { InstallmentChoice } from "@/features/installments/components/installment-choice";
import { useInstallments } from "@/features/installments/model/use-installments";
import { cn } from "@/lib/cn";
import { formatMoney, fromMinor } from "@/lib/format";
import { resolveCatalogProductId } from "@/lib/shop/catalog-ids";
import type { AddonCode } from "@/lib/shop/contract";
import type { ShopItem } from "@/lib/shop/store";

import { useProductAddons } from "../api/product-addons";
import type { GiftDetails, useStartCheckout } from "../api/use-start-checkout";
import { CheckoutRedirectOverlay } from "./checkout-redirect-overlay";
import { PayDialogCoupon, useProductCoupon } from "./pay-dialog-coupon";

export type PayDialogProps = {
  item: ShopItem;
  checkout: ReturnType<typeof useStartCheckout>;
  onClose: () => void;
  /** Paying for another person: no certificate add-ons, and the order is a gift. */
  gift?: { details: GiftDetails; onBack: () => void };
};

/**
 * "Buy now": choose how to pay for one product (card via Stripe, or Tamara in the UAE), then pay.
 * Product pages are static and don't mount React Query; the dialog brings its own client there.
 */
export default function PayDialogWithQueries(props: PayDialogProps) {
  const client = useContext(QueryClientContext);
  return client ? (
    <PayDialog {...props} />
  ) : (
    <QueryProvider>
      <PayDialog {...props} />
    </QueryProvider>
  );
}

function PayDialog({ item, checkout, onClose, gift }: PayDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // A live diploma is booked for one cohort (mode "diploma"); it has no certificate add-ons.
  const cohort = item.kind === "live_diploma" && item.productId && item.cohortId
    ? { productId: item.productId, cohortId: item.cohortId }
    : null;
  const offers = useProductAddons(item, cohort === null && !gift);
  const [chosen, setChosen] = useState<AddonCode[]>([]);
  const [shipping, setShipping] = useState<ShippingDraft>(EMPTY_SHIPPING);
  // Only add-ons the product still offers count (offers load after the dialog opens).
  const selected = offers.filter((offer) => chosen.includes(offer.code));
  const addonsAmount = selected.reduce((sum, offer) => sum + offer.amount, 0);
  const needsShipping = selected.some((offer) => offer.requiresShipping);
  const address = needsShipping ? shippingAddress(shipping) : null;
  const coupon = useProductCoupon(item, cohort?.productId ?? null);
  // The coupon discounts the product only; add-ons are never discounted.
  const price = item.priceAmount !== null ? Math.max(0, item.priceAmount - coupon.discount) + addonsAmount : null;
  const payment = usePaymentChoice(price !== null ? { amount: price, currency: CHECKOUT_CURRENCY } : undefined);
  // Installments are for the program alone: no gift, no certificate add-ons, and never a live diploma.
  const installments = useInstallments({
    of: { productId: () => resolveCatalogProductId(item) },
    itemKey: [item.kind, item.id, item.slug ?? ""].join(":"),
    couponCode: coupon.appliedCode,
    enabled: !gift && item.kind !== "live_diploma" && Boolean(item.priceAmount),
  });
  const direct = installments.selected && selected.length === 0;
  const firstPayment = installments.option?.payments[0];
  const tamara = !direct && payment.payment.provider === "tamara";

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
        // Click on the backdrop (the dialog element itself) closes it.
        if (event.target === event.currentTarget) close();
      }}
      aria-labelledby={titleId}
      className="m-auto max-h-[calc(100svh-1rem)] w-[min(30rem,calc(100vw-1rem))] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-panel border border-line-strong bg-surface p-0 text-fg backdrop:bg-ink/70"
    >
      <div className="flex flex-col gap-5 p-5 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="m-0 text-2xl leading-9 font-bold">
            {gift ? "ادفع وأرسل الهدية" : "اختر طريقة الدفع"}
          </h2>
          <button
            type="button"
            onClick={close}
            disabled={checkout.busy}
            aria-label="إغلاق"
            className="ma-btn ma-btn--bare ma-btn--icon size-11 shrink-0"
          >
            <X aria-hidden="true" className="size-5 fill-none" />
          </button>
        </div>

        {gift ? <GiftSummary gift={gift.details} onEdit={gift.onBack} disabled={checkout.busy} /> : null}

        <div className="flex flex-col gap-3 border-b border-line-strong pb-5">
          <div className="flex items-baseline justify-between gap-4">
            <p className="m-0 min-w-0 font-bold">{item.title}</p>
            {item.priceAmount !== null ? (
              <span className="flex shrink-0 flex-wrap items-baseline justify-end gap-x-2">
                {coupon.discount > 0 ? (
                  <del>
                    <Money amount={item.priceAmount} className="text-sm text-fg-muted" />
                  </del>
                ) : null}
                <Money amount={item.priceAmount - coupon.discount} className="text-xl font-bold" />
              </span>
            ) : null}
          </div>
          <CartLineAddons
            addons={offers.map((offer) => ({ ...offer, selected: chosen.includes(offer.code) }))}
            lineTitle={item.title}
            disabled={checkout.busy}
            onToggle={(code, on) => {
              checkout.clearError();
              setChosen((current) => (on ? [...new Set([...current, code])] : current.filter((value) => value !== code)));
            }}
          />
          {item.priceAmount !== null && item.priceAmount > 0 ? (
            <PayDialogCoupon
              state={coupon}
              disabled={checkout.busy}
            />
          ) : null}
          {(selected.length > 0 || coupon.appliedCode) && price !== null ? (
            <div className="flex items-baseline justify-between gap-4 border-t border-line pt-3">
              <p className="m-0 font-bold">الإجمالي</p>
              <Money amount={price} className="shrink-0 text-xl font-bold" />
            </div>
          ) : null}
          {needsShipping ? <ShippingAddressForm value={shipping} onChange={setShipping} disabled={checkout.busy} /> : null}
          {/* Guidelines §2.1: once Tamara is chosen, its product widget sits directly below the price.
              Loading it with the dialog would also load it for card payers, who never need it. */}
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
            <InstallmentChoice
              state={installments}
              name={name}
              unavailable={selected.length > 0 ? "التقسيط المباشر للبرنامج وحده. أزل إضافات الشهادة لتختاره." : null}
            />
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
                const target = installments.target();
                // A changed price or text is read again, and the box is empty then.
                if (target) void checkout.start(target).then(installments.refresh);
                return;
              }
              void checkout.start(
                gift
                  ? { mode: "gift", item, gift: gift.details, payment: payment.payment, couponCode: coupon.appliedCode }
                  : cohort
                  ? { mode: "diploma", ...cohort, payment: payment.payment, couponCode: coupon.appliedCode }
                  : {
                      mode: "product",
                      item,
                      payment: payment.payment,
                      addons: selected.map((offer) => offer.code),
                      shippingAddress: address,
                      couponCode: coupon.appliedCode,
                    },
              );
            }}
            disabled={
              checkout.busy ||
              (direct ? !installments.ready : payment.incomplete) ||
              price === null ||
              (needsShipping && !address) ||
              coupon.checking ||
              (coupon.code !== null && coupon.quote.isFetching)
            }
            aria-busy={checkout.busy}
            className={cn("ma-btn ma-btn--primary ma-btn--lg ma-btn--block gap-2", checkout.busy && "is-loading")}
          >
            <Lock aria-hidden="true" className="size-5 fill-none" />
            {checkout.busy ? "جارٍ تجهيز الدفع…" : direct ? "ادفع القسط الأول" : tamara ? "ادفع بالتقسيط مع تمارا" : "ادفع بالبطاقة"}
            {!checkout.busy && direct && firstPayment ? (
              <bdi dir="ltr">{formatMoney(fromMinor(firstPayment.amount_minor), installments.quote?.currency_code ?? undefined)}</bdi>
            ) : null}
            {!checkout.busy && !direct && !tamara && price !== null ? (
              <>
                {" · "}
                <Money amount={price} />
              </>
            ) : null}
          </button>
          <p className="m-0 flex items-start gap-2 text-sm leading-6 text-fg-muted">
            <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 fill-none" />
            {tamara
              ? `ستنتقل إلى صفحة تمارا الآمنة لاختيار خطتك وإتمام الدفع ب${payment.market?.currencyAr ?? "عملة بلدك"}.`
              : direct
                ? "تدفع القسط الأول في صفحة Stripe الآمنة، وتُحفظ بطاقتك لدى Stripe لسحب بقية الأقساط. لا نرى بياناتها."
                : "تتم عملية الدفع في صفحة Stripe الآمنة. لا نحفظ بيانات بطاقتك."}
          </p>
        </div>
      </div>
      {/* Inside the dialog: a modal dialog sits above everything else on the page. */}
      <CheckoutRedirectOverlay phase={checkout.phase} checkoutUrl={checkout.checkoutUrl} onCancel={checkout.cancel} />
    </dialog>
  );
}
