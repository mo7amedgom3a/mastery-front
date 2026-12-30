"use client";

import { useCallback, useRef, useState } from "react";

import { routes } from "@/config/routes";
import { ApiError } from "@/lib/api/client";
import {
  CHECKOUT_CURRENCY,
  createCheckoutSession,
  quoteCart,
  type CheckoutSessionRequest,
  type CheckoutSessionResponse,
  type ShippingAddress,
} from "@/lib/api/commerce";
import { createGiftCheckout, type GiftCheckoutRequest } from "@/lib/api/gifts";
import { createInstallmentCheckout, type InstallmentCheckoutRequest } from "@/lib/api/installments";
import { startPackCheckout } from "@/lib/api/study";
import { createSubscriptionCheckout, renewMySubscription, type SubscriptionCheckoutResponse } from "@/lib/api/subscriptions";
import { requestSignIn } from "@/features/auth/sign-in-gate/store";
import { trackCheckout } from "@/lib/observability/behavior";
import { currentReferral } from "@/lib/referral";
import { resolveCatalogProductId } from "@/lib/shop/catalog-ids";
import { syncAccountCart } from "@/lib/shop/cart-sync";
import type { ShopItem } from "@/lib/shop/store";
import type { AddonCode } from "@/lib/shop/contract";
import { ensureAuthStatus } from "@/lib/shop/use-shop-actions";

import { checkoutKey, rotateCheckoutKey, savePendingCheckout } from "../model/checkout-session";
import { incentivesRequest, useCheckoutIncentives } from "../model/incentives-store";
import { usePaymentRedirect } from "./use-payment-redirect";

/**
 * Who takes the payment. By card, `payCurrency` charges a one-time purchase in the buyer's currency (SAR, AED).
 * For Tamara, `phone` is the full international number (`+966…`, `+971…`).
 */
export type CheckoutPayment = { provider: "stripe"; payCurrency?: string } | { provider: "tamara"; phone: string };

export type CheckoutTarget =
  /** `shippingAddress`: required when the cart holds a printed certificate. */
  | { mode: "cart"; payment?: CheckoutPayment; shippingAddress?: ShippingAddress | null; whatsapp?: string | null }
  | {
      mode: "product";
      item: ShopItem;
      payment?: CheckoutPayment;
      /** Certificate add-ons bought with the product (CPD, printed copy); never discounted. */
      addons?: AddonCode[];
      /** Required when `addons` has the printed copy. */
      shippingAddress?: ShippingAddress | null;
      /** A coupon the product quote confirmed (add-ons are never discounted). */
      couponCode?: string | null;
    }
  /** A live diploma bought straight from its detail page: known product + cohort, no legacy item.
   *  `whatsapp`: where the team writes, for a cohort sold before its date or course is ready. */
  | { mode: "diploma"; productId: string; cohortId: string; whatsapp?: string | null; payment?: CheckoutPayment; couponCode?: string | null }
  /** A subscription plan: recurring by card, or paid once for `prepaidYears` (card or Tamara); company plans carry their seats. */
  | {
      mode: "subscription";
      planId: string;
      seatCount?: number;
      companyName?: string;
      /** Company plans: who to contact about the subscription. */
      contact?: { name: string; email: string; phone?: string; job_title?: string };
      /** The team lead saved on the details step; checkout links its order to it. */
      leadId?: string | null;
      /** Where "back" on the payment page returns (defaults to the page that asks what stopped them). */
      cancelUrl?: string;
      /** A coupon the quote confirmed for this plan (first period, or longer per the coupon). */
      couponCode?: string | null;
      /** An internal page the success page sends the student to once the subscription is active. */
      returnTo?: string | null;
      /** One payment for this many years, with no automatic renewal. Tamara needs it. */
      prepaidYears?: number;
      /** With `prepaidYears`: the student's subscription the years are added to. */
      renews?: string;
      payment?: CheckoutPayment;
    }
  /** A product or an individual plan for another person: a plan is one payment for one period, card only. */
  | {
      mode: "gift";
      /** What is given: a shop item, or a plan's catalog product. */
      item: ShopItem | { productId: string };
      gift: GiftDetails;
      payment?: CheckoutPayment;
      couponCode?: string | null;
    }
  /** A product or an annual plan in the academy's own installments: the first payment now, by card. */
  | {
      mode: "installments";
      of: { productId: () => Promise<string>; cohortId?: string | null } | { planId: string };
      templateId: string;
      /** What the customer read and agreed to. */
      consent: InstallmentCheckoutRequest["consent"];
      couponCode?: string | null;
      /** Decides the currency; null leaves it to the account. */
      countryCode?: string | null;
      returnTo?: string | null;
      payment?: undefined;
    }
  /** A pack of points for «ماستري الذكي»: card only. */
  | { mode: "points"; packId: string; payment?: undefined };

/** Who the gift is for, and how it is signed. */
export type GiftDetails = { recipientName: string; recipientEmail: string; message: string; senderName: string };

const STRIPE: CheckoutPayment = { provider: "stripe" };

export type CheckoutPhase = "idle" | "preparing" | "redirecting";

/** How often a "still being prepared" answer is retried with the same key before giving up. */
const MAX_IN_PROGRESS_RETRIES = 3;

class CheckoutProblem extends Error {}

function errorCode(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const detail = error.details.detail;
  return typeof detail === "object" && detail !== null && "code" in detail && typeof detail.code === "string"
    ? detail.code
    : null;
}

/** The number is not part of what is bought (no fingerprint): correcting it resumes the same order and saves the new one. */
const whatsappField = (whatsapp?: string | null) => (whatsapp ? { whatsapp } : {});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Opens the payment session (Stripe or Tamara) under a stable idempotency key. "Still being
 * prepared" (another request with this key is mid-flight) is retried with the same key; a key that
 * ended or was used for a different request is replaced once.
 */
async function openSession(
  create: (key: string) => Promise<CheckoutSessionResponse | SubscriptionCheckoutResponse>,
  fingerprint: string,
): Promise<CheckoutSessionResponse | SubscriptionCheckoutResponse> {
  let key = checkoutKey(fingerprint);
  let rotated = false;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await create(key);
    } catch (error) {
      const code = errorCode(error);
      if (code === "checkout_in_progress" && attempt < MAX_IN_PROGRESS_RETRIES) {
        const seconds = Number((error as ApiError).details.retryAfter) || 1;
        await wait(Math.min(seconds, 5) * 1000 * (attempt + 1));
        continue;
      }
      if ((code === "idempotency_key_reused" || code === "idempotency_key_expired") && !rotated) {
        key = rotateCheckoutKey(fingerprint);
        rotated = true;
        continue;
      }
      throw error;
    }
  }
}

/** Another provider, or another currency, is another order under its own key. */
const providerKey = (payment: CheckoutPayment) => (payment.provider === "stripe" && payment.payCurrency ? `stripe:${payment.payCurrency}` : payment.provider);

const payCurrencyField = (payment: CheckoutPayment) =>
  payment.provider === "stripe" && (payment.payCurrency === "SAR" || payment.payCurrency === "AED") ? { pay_currency: payment.payCurrency as "SAR" | "AED" } : {};

function paymentFields(payment: CheckoutPayment) {
  const origin = window.location.origin;
  // The backend appends order_id and payment_intent_id (and Stripe the session id). The referral
  // attributes a customer who has no partner yet; it is not part of what is bought (no fingerprint).
  const urls = {
    success_url: `${origin}${routes.checkoutSuccess}`,
    cancel_url: `${origin}${routes.checkoutCancelled}`,
    referral: currentReferral() ?? null,
  };
  if (payment.provider === "stripe") return { provider: "stripe" as const, ...urls };
  return {
    provider: "tamara" as const,
    phone_number: payment.phone,
    failure_url: `${origin}${routes.checkoutFailed}`,
    ...urls,
  };
}

async function prepareCart(
  payment: CheckoutPayment,
  shippingAddress?: ShippingAddress | null,
  whatsapp?: string | null,
): Promise<{ body: CheckoutSessionRequest; fingerprint: string }> {
  // Lines added as a guest, or on another tab, reach the account cart before it is charged.
  await syncAccountCart();
  const quote = await quoteCart(undefined, incentivesRequest(useCheckoutIncentives.getState()));
  const lines = quote.lines ?? [];
  if (lines.length === 0) throw new CheckoutProblem("سلتك فارغة.");
  if (quote.unavailable_product_ids.length > 0) {
    throw new CheckoutProblem("بعض المنتجات في سلتك لم تعد متاحة للشراء. أزلها ثم أكمل الدفع.");
  }
  const needsShipping = lines.some((line) => (line.addons ?? []).some((addon) => addon.selected && addon.requires_shipping));
  if (needsShipping && !shippingAddress) {
    throw new CheckoutProblem("أدخل عنوان شحن الشهادة المطبوعة ثم أكمل الدفع.");
  }
  // Only what the quote accepted is sent: a rejected code stays on screen but never fails the payment.
  const couponCode = quote.coupon?.status === "applied" ? quote.coupon.code : null;
  const voucherIds = (quote.vouchers_applied ?? []).map((voucher) => voucher.voucher_id);
  // The provider is part of what is bought: switching to Tamara is a new order, not a reused key.
  // So are the coupon and vouchers: another discount is another order.
  const fingerprint = [
    "cart",
    providerKey(payment),
    lines
      .map((line) => {
        const addons = (line.addons ?? []).filter((addon) => addon.selected).map((addon) => addon.code).toSorted();
        return `${line.product_id}x${line.quantity}${addons.length ? `+${addons.join("+")}` : ""}`;
      })
      .toSorted()
      .join(","),
    quote.total_amount_minor,
    quote.currency_code,
    couponCode ?? "",
    voucherIds.toSorted().join(","),
    // Another address is another request for the same key: it must open its own session.
    needsShipping && shippingAddress ? JSON.stringify(shippingAddress) : "",
  ].join("|");
  return {
    body: {
      currency_code: quote.currency_code,
      quantity: 1,
      ...paymentFields(payment),
      ...payCurrencyField(payment),
      ...whatsappField(whatsapp),
      ...(couponCode ? { coupon_code: couponCode } : {}),
      ...(voucherIds.length ? { voucher_ids: voucherIds } : {}),
      ...(needsShipping && shippingAddress ? { shipping_address: shippingAddress } : {}),
    },
    fingerprint,
  };
}

async function prepareProduct(
  item: ShopItem,
  payment: CheckoutPayment,
  addons: AddonCode[] = [],
  shippingAddress?: ShippingAddress | null,
  couponCode?: string | null,
): Promise<{ body: CheckoutSessionRequest; fingerprint: string }> {
  const productId = await resolveCatalogProductId(item);
  const codes = [...new Set(addons)].toSorted();
  const needsShipping = codes.includes("physical_certificate");
  if (needsShipping && !shippingAddress) {
    throw new CheckoutProblem("أدخل عنوان شحن الشهادة المطبوعة ثم أكمل الدفع.");
  }
  return {
    body: {
      product_id: productId,
      quantity: 1,
      currency_code: CHECKOUT_CURRENCY,
      ...paymentFields(payment),
      ...payCurrencyField(payment),
      ...(couponCode ? { coupon_code: couponCode } : {}),
      ...(codes.length ? { addons: codes } : {}),
      ...(needsShipping && shippingAddress ? { shipping_address: shippingAddress } : {}),
    },
    // As for the cart: another provider is another order, under its own key; so are other add-ons
    // and another shipping address.
    fingerprint: [
      "product",
      providerKey(payment),
      productId,
      "1",
      codes.join("+"),
      needsShipping && shippingAddress ? JSON.stringify(shippingAddress) : "",
      couponCode ?? "",
    ].join("|"),
  };
}

async function prepareDiploma(
  productId: string,
  cohortId: string,
  payment: CheckoutPayment,
  couponCode?: string | null,
  whatsapp?: string | null,
): Promise<{ body: CheckoutSessionRequest; fingerprint: string }> {
  return {
    body: {
      product_id: productId,
      cohort_id: cohortId,
      quantity: 1,
      currency_code: CHECKOUT_CURRENCY,
      ...paymentFields(payment),
      ...payCurrencyField(payment),
      ...whatsappField(whatsapp),
      ...(couponCode ? { coupon_code: couponCode } : {}),
    },
    // Another coupon is another order.
    fingerprint: `diploma|${providerKey(payment)}|${productId}|${cohortId}|${couponCode ?? ""}`,
  };
}

async function prepareGift(
  target: Extract<CheckoutTarget, { mode: "gift" }>,
  payment: CheckoutPayment,
): Promise<{ body: GiftCheckoutRequest; fingerprint: string }> {
  const productId = "kind" in target.item ? await resolveCatalogProductId(target.item) : target.item.productId;
  const recipient = {
    recipient_name: target.gift.recipientName.trim(),
    recipient_email: target.gift.recipientEmail.trim(),
    message: target.gift.message.trim() || null,
    sender_name: target.gift.senderName.trim() || null,
  };
  return {
    body: {
      product_id: productId,
      ...recipient,
      ...paymentFields(payment),
      // `next` tells the return page that this was a gift before the order is loaded.
      success_url: `${window.location.origin}${routes.checkoutSuccess}?next=${encodeURIComponent(routes.studentGifts)}`,
      cancel_url: window.location.href,
      ...(target.couponCode ? { coupon_code: target.couponCode } : {}),
    },
    // Another person, or another message, is another gift.
    fingerprint: ["gift", payment.provider, productId, JSON.stringify(recipient), target.couponCode ?? ""].join("|"),
  };
}

function messageFor(error: unknown, provider: CheckoutPayment["provider"], mode: CheckoutTarget["mode"]): string {
  if (error instanceof CheckoutProblem) return error.message;
  if (error instanceof ApiError && mode === "points") {
    if (error.status === 403) return "تحتاج إلى دورة أو اشتراك فعّال لشراء النقاط.";
    if (error.status === 404) return "لم تعد هذه الحزمة متاحة. حدّث الصفحة واختر حزمة أخرى.";
  }
  if (error instanceof ApiError && mode === "installments" && error.status === 409 && errorCode(error) === null) {
    const detail = String(error.details.detail ?? "");
    if (detail.includes("already pay for this")) return "لديك عقد تقسيط قائم لهذا البرنامج. تجده في صفحة أقساطي.";
    if (/late/i.test(detail)) return "لديك قسط متأخر. سدّده من صفحة أقساطي ثم ابدأ عقداً جديداً.";
    if (/price|terms|no longer offered/i.test(detail)) return "تغيّرت الأقساط أو شروطها. راجع الجدول من جديد ثم وافق عليه.";
  }
  if (error instanceof ApiError && mode === "gift") {
    const detail = error.details.detail;
    if (error.status === 422 && typeof detail === "string" && detail.includes("not yours")) {
      return "هذا بريدك أنت. اكتب بريد الشخص الذي تهديه.";
    }
    if (error.status === 409 && typeof detail === "string" && detail.includes("as a gift")) return "لا يمكن إهداء هذا المنتج حالياً.";
  }
  if (error instanceof ApiError && mode === "subscription" && typeof error.details.detail === "string") {
    if (error.status === 409 && error.details.detail.includes("renews by itself")) {
      return "اشتراكك يتجدد تلقائياً بالبطاقة. أوقف التجديد التلقائي أولاً ثم ادفع مقدماً.";
    }
    if (error.status === 422 && /paid|years|in advance/i.test(error.details.detail)) return "لم تعد هذه المدة متاحة لهذه الباقة. حدّث الصفحة واختر مدة أخرى.";
  }
  if (error instanceof ApiError && provider === "tamara") {
    const code = errorCode(error);
    const incentive = code === "voucher_unavailable" || Boolean(code?.startsWith("coupon_"));
    if (error.status === 409 && code !== "checkout_in_progress" && !incentive) {
      return "أدخل رقم جوال إماراتي صالح للدفع عبر تمارا.";
    }
    if (error.status === 503) return "تمارا غير متاحة حالياً لهذا الطلب. جرّب الدفع بالبطاقة.";
  }
  if (error instanceof ApiError) {
    if (error.status === 404) return "هذا المنتج غير متاح للشراء حالياً.";
    if (error.status === 409) {
      const code = errorCode(error);
      if (code === "voucher_unavailable") return "تغيّر رصيد إحدى القسائم. راجع طلبك ثم حاول مجدداً.";
      if (code?.startsWith("coupon_")) return "لم تعد القسيمة صالحة لهذا الطلب. أزلها أو جرّب قسيمة أخرى.";
      if (errorCode(error) === "cohort_waitlisted") {
        return "اكتملت مقاعد هذه الدفعة. أضفناك إلى قائمة الانتظار وسنخبرك فور توفّر مقعد.";
      }
      return errorCode(error) === "checkout_in_progress"
        ? "ما زلنا نجهّز صفحة الدفع. حاول مجدداً بعد لحظات."
        : "تغيّرت سلتك أو لم تعد متاحة للدفع. حدّث الصفحة وحاول مجدداً.";
    }
    if (error.status === 422) {
      if (errorCode(error) === "invalid_whatsapp") return "تأكد من رمز الدولة ورقم واتساب، ثم حاول مجدداً.";
      if (errorCode(error) === "shipping_country_not_supported") {
        return "الشهادة المطبوعة تُشحن داخل المملكة العربية السعودية فقط. اختر عنواناً في السعودية أو أزل النسخة المطبوعة.";
      }
      const detail = error.details.detail;
      return typeof detail === "string" && /Team size|Company name/.test(detail)
        ? "راجع حجم الفريق واسم الشركة ثم حاول مجدداً."
        : "تحقّق من البيانات المدخلة ثم حاول مجدداً.";
    }
    if (error.status === 429) return "محاولات كثيرة في وقت قصير. انتظر قليلاً ثم حاول مجدداً.";
    if (error.status >= 500) return "الدفع غير متاح حالياً. حاول مجدداً بعد قليل.";
  }
  return "تعذّر بدء الدفع. تحقّق من اتصالك وحاول مجدداً.";
}

function askToSignIn(mode: CheckoutTarget["mode"]) {
  requestSignIn({
    title: "سجّل الدخول لإتمام الدفع",
    lead:
      mode === "cart"
        ? "نربط مشترياتك بحسابك لتجدها من أي جهاز. سلتك محفوظة كما هي، وستكمل الدفع من هنا بعد الدخول."
        : mode === "gift"
          ? "نحفظ هديتك في حسابك لتعرف متى تُفتح. ما كتبته محفوظ، وستكمل الدفع من هنا بعد الدخول."
          : "نربط مشترياتك بحسابك لتجدها من أي جهاز. اختياراتك والكوبون محفوظة، وستكمل الدفع من هنا بعد الدخول.",
    surface: `checkout_${mode}`,
  });
}

/**
 * The pay / buy-now button. One checkout at a time: while one is being prepared, further presses
 * return the same promise (and the same idempotency key protects against a second tab or a retry).
 * Guests are asked to sign in first. On success the browser leaves for the provider, so the button
 * stays busy until the page unloads; coming back with the browser's back button, or `cancel` when the
 * payment page doesn't open, resets it (paying again resumes the same order).
 */
export function useStartCheckout() {
  const inFlight = useRef<Promise<void> | null>(null);
  const [phase, setPhase] = useState<CheckoutPhase>("idle");
  const [error, setError] = useState<string | null>(null);

  /** The attempt the page is waiting for: an answer to a cancelled one must not redirect. */
  const attempt = useRef(0);
  const { checkoutUrl, leave, cancel } = usePaymentRedirect(
    useCallback(() => {
      attempt.current += 1;
      inFlight.current = null;
      setPhase("idle");
    }, []),
  );

  const run = useCallback(async (target: CheckoutTarget) => {
    const current = (attempt.current += 1);
    setError(null);
    setPhase("preparing");
    let leaving = false;
    try {
      if (!(await ensureAuthStatus())) {
        // Signed in over the page: the cart, the pay dialog (its coupon and method) or the plan stay as they were,
        // and paying is one more press, at the price the account gets (a coupon is checked again for it).
        if (attempt.current === current) askToSignIn(target.mode);
        return;
      }

      const payment = target.payment ?? STRIPE;
      let session: CheckoutSessionResponse | SubscriptionCheckoutResponse;
      let fingerprint: string;
      if (target.mode === "subscription") {
        const origin = window.location.origin;
        // Seats are part of what is bought: another seat count is another order, under its own key.
        fingerprint = [
          "subscription",
          payment.provider,
          target.planId,
          target.seatCount ?? 1,
          target.couponCode ?? "",
          // Another number of years, renewed subscription or Tamara mobile is another order too.
          ...(target.prepaidYears ? [target.prepaidYears, target.renews ?? "", payment.provider === "tamara" ? payment.phone : ""] : []),
        ].join("|");
        const successUrl = `${origin}${routes.checkoutSuccess}${target.returnTo ? `?next=${encodeURIComponent(target.returnTo)}` : ""}`;
        const cancelUrl = `${origin}${target.cancelUrl ?? routes.checkoutCancelled}`;
        const provider =
          payment.provider === "tamara"
            ? { provider: "tamara" as const, phone_number: payment.phone, failure_url: `${origin}${routes.checkoutFailed}` }
            : { provider: "stripe" as const };
        const renewal =
          target.renews && target.prepaidYears
            ? { subscriptionId: target.renews, body: { ...provider, years: target.prepaidYears, coupon_code: target.couponCode ?? null, success_url: successUrl, cancel_url: cancelUrl } }
            : null;
        const body = {
          ...provider,
          prepaid_years: target.prepaidYears ?? null,
          plan_id: target.planId,
          seat_count: target.seatCount ?? null,
          company_name: target.companyName?.trim() || null,
          contact: target.contact ?? null,
          lead_id: target.leadId ?? null,
          success_url: successUrl,
          cancel_url: cancelUrl,
          // Attributes a customer with no partner yet; not part of what is bought (no fingerprint).
          referral: currentReferral() ?? null,
          coupon_code: target.couponCode ?? null,
        };
        session = await openSession(
          (key) => (renewal ? renewMySubscription(renewal.subscriptionId, renewal.body, key) : createSubscriptionCheckout(body, key)),
          fingerprint,
        );
      } else if (target.mode === "installments") {
        const { of, consent } = target;
        const item = "planId" in of ? { plan_id: of.planId } : { product_id: await of.productId() };
        const { success_url, cancel_url, referral } = paymentFields(STRIPE);
        // Another plan, total, currency or coupon is another contract.
        fingerprint = ["installments", JSON.stringify(item), target.templateId, consent.total_minor, consent.currency, target.couponCode ?? ""].join("|");
        const body: InstallmentCheckoutRequest = {
          ...item,
          template_id: target.templateId,
          consent,
          coupon_code: target.couponCode ?? null,
          country_code: target.countryCode ?? null,
          success_url: target.returnTo ? `${success_url}?next=${encodeURIComponent(target.returnTo)}` : success_url,
          cancel_url,
          referral,
        };
        session = await openSession((key) => createInstallmentCheckout(body, key), fingerprint);
      } else if (target.mode === "points") {
        const origin = window.location.origin;
        fingerprint = `points|stripe|${target.packId}`;
        const body = {
          // `next` tells the return page what was bought before the order is loaded.
          success_url: `${origin}${routes.checkoutSuccess}?next=${encodeURIComponent(routes.studentPoints)}`,
          cancel_url: `${origin}${routes.studentPoints}`,
        };
        session = await openSession((key) => startPackCheckout(target.packId, body, key), fingerprint);
      } else if (target.mode === "gift") {
        const prepared = await prepareGift(target, payment);
        fingerprint = prepared.fingerprint;
        session = await openSession((key) => createGiftCheckout(prepared.body, key), fingerprint);
      } else {
        const prepared =
          target.mode === "cart"
            ? await prepareCart(payment, target.shippingAddress, target.whatsapp)
            : target.mode === "product"
              ? await prepareProduct(target.item, payment, target.addons, target.shippingAddress, target.couponCode)
              : await prepareDiploma(target.productId, target.cohortId, payment, target.couponCode, target.whatsapp);
        fingerprint = prepared.fingerprint;
        session = await openSession((key) => createCheckoutSession(prepared.body, key), fingerprint);
      }
      if (attempt.current !== current) return;
      savePendingCheckout({
        orderId: session.order_id,
        paymentIntentId: session.payment_intent_id,
        fingerprint,
        target: target.mode === "installments" || target.mode === "points" ? undefined : target,
      });
      trackCheckout("order_created", {
        order_id: session.order_id,
        status: session.status,
        total: session.amount_minor / 100,
        currency: session.currency_code,
        mode: target.mode,
        provider: session.provider,
      });
      leaving = true;
      setPhase("redirecting");
      leave(session.checkout_url);
    } catch (cause) {
      if (attempt.current !== current) return;
      if (cause instanceof ApiError && cause.status === 401) {
        askToSignIn(target.mode);
      } else {
        setError(messageFor(cause, (target.payment ?? STRIPE).provider, target.mode));
      }
    } finally {
      if (!leaving && attempt.current === current) {
        inFlight.current = null;
        setPhase("idle");
      }
    }
  }, [leave]);

  const start = useCallback(
    (target: CheckoutTarget): Promise<void> => {
      inFlight.current ??= run(target);
      return inFlight.current;
    },
    [run],
  );

  return { start, cancel, checkoutUrl, phase, busy: phase !== "idle", error, clearError: useCallback(() => setError(null), []) };
}
