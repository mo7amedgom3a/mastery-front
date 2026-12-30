"use client";

import { QueryClientContext } from "@tanstack/react-query";
import { Award, ChevronDown } from "lucide-react";
import { useContext, useState } from "react";

import { QueryProvider } from "@/components/providers/query-provider";
import { Money } from "@/components/shop/money";
import { CartLineAddons } from "@/features/cart/components/cart-line-addons";
import { CardWayRow, TamaraWayRow } from "@/features/cart/components/payment-method-picker";
import { EMPTY_SHIPPING, shippingAddress, ShippingAddressForm, type ShippingDraft } from "@/features/cart/components/shipping-address-form";
import { TamaraWidget } from "@/features/cart/components/tamara-widget";
import { usePaymentChoice } from "@/features/cart/components/use-payment-choice";
import { CHECKOUT_CURRENCY } from "@/lib/api/commerce";
import { GiftSummary } from "@/features/gifts/components/gift-summary";
import { InstallmentsConsent, InstallmentsHint, InstallmentsPanel, InstallmentsTotal } from "@/features/installments/components/installments-panel";
import { useInstallments } from "@/features/installments/model/use-installments";
import { CheckoutWhatsapp, useCheckoutWhatsapp } from "@/features/whatsapp/checkout-whatsapp";
import { fromMinor } from "@/lib/format";
import { resolveCatalogProductId } from "@/lib/shop/catalog-ids";
import type { AddonCode } from "@/lib/shop/contract";
import type { ShopItem } from "@/lib/shop/store";

import { useProductAddons } from "../api/product-addons";
import type { GiftDetails, useStartCheckout } from "../api/use-start-checkout";
import { CheckoutRedirectOverlay } from "./checkout-redirect-overlay";
import { PayDialogCoupon, useProductCoupon } from "./pay-dialog-coupon";
import { PayWayRow, PayWays, type PayWay } from "./pay-ways";
import { PayAction, PayWindow, SummaryRow } from "./pay-window";

export type PayDialogProps = {
  item: ShopItem;
  checkout: ReturnType<typeof useStartCheckout>;
  onClose: () => void;
  /** Paying for another person: no certificate add-ons, and the order is a gift. */
  gift?: { details: GiftDetails; onBack: () => void };
};

/**
 * «اشترِ الآن», on one page: pay for one product by card (Stripe), through Tamara, or in the academy's own
 * monthly installments. Each is a row that opens its own choices.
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
  // A live diploma is booked for one cohort (mode "diploma"); it has no certificate add-ons.
  const cohort = item.kind === "live_diploma" && item.productId && item.cohortId
    ? { productId: item.productId, cohortId: item.cohortId }
    : null;
  const offers = useProductAddons(item, cohort === null && !gift);
  const [chosen, setChosen] = useState<AddonCode[]>([]);
  const [shipping, setShipping] = useState<ShippingDraft>(EMPTY_SHIPPING);
  const [addonsOpen, setAddonsOpen] = useState(false);
  const [split, setSplit] = useState(false);
  // Only add-ons the product still offers count (offers load after the dialog opens).
  const selected = offers.filter((offer) => chosen.includes(offer.code));
  const addonsAmount = selected.reduce((sum, offer) => sum + offer.amount, 0);
  const needsShipping = selected.some((offer) => offer.requiresShipping);
  const address = needsShipping ? shippingAddress(shipping) : null;
  const coupon = useProductCoupon(item, cohort?.productId ?? null);
  // The coupon discounts the product only; add-ons are never discounted.
  const price = item.priceAmount !== null ? Math.max(0, item.priceAmount - coupon.discount) + addonsAmount : null;
  const payment = usePaymentChoice(price !== null ? { amount: price, currency: CHECKOUT_CURRENCY } : undefined, { oneTime: !gift });
  // Not for a gift, and never for a live diploma.
  const installments = useInstallments({
    of: { productId: () => resolveCatalogProductId(item) },
    itemKey: [item.kind, item.id, item.slug ?? ""].join(":"),
    couponCode: coupon.appliedCode,
    enabled: !gift && item.kind !== "live_diploma" && Boolean(item.priceAmount),
  });
  const direct = split && installments.offered;
  // A live diploma's dates and joining details go to WhatsApp; installments remind on it.
  const whatsapp = useCheckoutWhatsapp(gift ? null : cohort ? "required" : direct ? "optional" : null);
  // Tamara leaves by itself when the amount leaves its limits (`usePaymentChoice`), back to the card.
  const way: PayWay = direct ? "installments" : payment.method;
  const firstPayment = installments.option?.payments[0];
  const tamara = way === "tamara";
  const inPlan = (minor: number) => <Money amount={fromMinor(minor)} currency={installments.quote?.currency_code ?? undefined} />;

  const pay = () => {
    whatsapp.save();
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
          ? { mode: "diploma", ...cohort, whatsapp: whatsapp.number, payment: payment.payment, couponCode: coupon.appliedCode }
          : {
              mode: "product",
              item,
              payment: payment.payment,
              addons: selected.map((offer) => offer.code),
              shippingAddress: address,
              couponCode: coupon.appliedCode,
            },
    );
  };

  return (
    <PayWindow
      title={gift ? "ادفع وأرسل الهدية" : "أكمل الشراء"}
      subject={item.title}
      busy={checkout.busy}
      onClose={onClose}
      summary={
        <>
          {/* The lines only when there is more than one thing to add up. */}
          {!direct && selected.length > 0 && item.priceAmount !== null ? (
            <>
              <SummaryRow label="السعر">
                <Money amount={item.priceAmount} />
              </SummaryRow>
              {coupon.discount > 0 ? (
                <SummaryRow label="الخصم">
                  <Money amount={-coupon.discount} />
                </SummaryRow>
              ) : null}
              {selected.map((offer) => (
                <SummaryRow key={offer.code} label={offer.title}>
                  <Money amount={offer.amount} />
                </SummaryRow>
              ))}
            </>
          ) : null}
          {direct ? (
            <InstallmentsTotal state={installments} />
          ) : (
            <SummaryRow label="الإجمالي" strong>
              {price !== null ? (
                <span className="flex items-baseline gap-2">
                  {coupon.discount > 0 && selected.length === 0 && item.priceAmount !== null ? (
                    <s className="text-base font-medium text-fg-muted">
                      <Money amount={item.priceAmount} />
                    </s>
                  ) : null}
                  <Money amount={price} />
                </span>
              ) : (
                "—"
              )}
            </SummaryRow>
          )}
          {item.priceAmount !== null && item.priceAmount > 0 ? <PayDialogCoupon state={coupon} disabled={checkout.busy} /> : null}
          {/* Guidelines §2.1: once Tamara is chosen, its product widget sits directly below the price.
              Loading it with the dialog would also load it for card payers, who never need it. */}
          {tamara && payment.widgetOptions ? <TamaraWidget options={payment.widgetOptions} placement="cart" /> : null}
        </>
      }
      action={
        <>
          {direct ? <InstallmentsConsent state={installments} /> : null}
          <PayAction
            error={checkout.error}
            busy={checkout.busy}
            disabled={
              price === null ||
              coupon.checking ||
              whatsapp.missing ||
              (coupon.code !== null && coupon.quote.isFetching) ||
              (direct ? !installments.ready : payment.incomplete || (needsShipping && !address))
            }
            onPay={pay}
            way={way}
            subject={item.title}
          >
            {direct ? (
              <>ادفع القسط الأول {firstPayment ? inPlan(firstPayment.amount_minor) : null}</>
            ) : tamara ? (
              "ادفع بالتقسيط مع تمارا"
            ) : (
              <>ادفع بالبطاقة {payment.cardLocal ? <>· <Money {...payment.cardLocal} /></> : price !== null ? <>· <Money amount={price} /></> : null}</>
            )}
          </PayAction>
        </>
      }
      overlay={<CheckoutRedirectOverlay phase={checkout.phase} checkoutUrl={checkout.checkoutUrl} onCancel={checkout.cancel} />}
    >
      {gift ? <GiftSummary gift={gift.details} onEdit={gift.onBack} disabled={checkout.busy} /> : null}
      {cohort ? <CheckoutWhatsapp state={whatsapp} disabled={checkout.busy} /> : null}
      <PayWays
        value={way}
        onChange={(next) => {
          checkout.clearError();
          setSplit(next === "installments");
          if (next !== "installments") payment.setMethod(next);
        }}
        disabled={checkout.busy}
      >
        <CardWayRow />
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
        />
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
            <InstallmentsPanel state={installments} about={selected.length > 0 ? "التقسيط للبرنامج وحده، دون إضافات الشهادة التي اخترتها." : null} />
          </PayWayRow>
        ) : null}
      </PayWays>
      {/* After the plan it is about. */}
      {cohort ? null : <CheckoutWhatsapp state={whatsapp} lead="نذكّرك على واتساب بموعد كل قسط، ونخبرك إن تعذّر سحبه." disabled={checkout.busy} />}
      {direct ? null : (
        <>
          {/* One line until asked for: the total and the pay button come first. */}
          {offers.length > 0 && !addonsOpen ? (
            <button
              type="button"
              aria-expanded={false}
              disabled={checkout.busy}
              onClick={() => setAddonsOpen(true)}
              className="flex min-h-11 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-start text-sm text-fg"
            >
              <Award aria-hidden="true" className="size-4 shrink-0 fill-none text-accent" />
              <span className="min-w-0 flex-1 font-semibold">أضف {offers.length === 1 ? offers[0].title : "شهادة معتمدة أو مطبوعة"}</span>
              <span className="shrink-0 text-fg-muted">
                {offers.length > 1 ? "من " : null}
                <Money amount={Math.min(...offers.map((offer) => offer.amount))} />
              </span>
              <ChevronDown aria-hidden="true" className="size-4 shrink-0 fill-none text-fg-muted" />
            </button>
          ) : null}
          <CartLineAddons
            addons={(addonsOpen ? offers : []).map((offer) => ({ ...offer, selected: chosen.includes(offer.code) }))}
            lineTitle={item.title}
            disabled={checkout.busy}
            onToggle={(code, on) => {
              checkout.clearError();
              setChosen((current) => (on ? [...new Set([...current, code])] : current.filter((value) => value !== code)));
            }}
          />
          {needsShipping ? <ShippingAddressForm value={shipping} onChange={setShipping} disabled={checkout.busy} /> : null}
        </>
      )}
    </PayWindow>
  );
}
