"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { Money } from "@/components/shop/money";
import { requestSignIn } from "@/features/auth/sign-in-gate/store";
import { useAutoDiscount } from "@/features/promotions/components/auto-coupons-context";
import { CouponBox, couponProblem } from "@/features/promotions/components/coupon-box";
import { ApiError } from "@/lib/api/client";
import { quoteProduct } from "@/lib/api/commerce";
import { useAuthStore } from "@/lib/auth/store";
import { resolveCatalogProductId } from "@/lib/shop/catalog-ids";
import { catalogSlug } from "@/lib/shop/product-links";
import type { ShopItem } from "@/lib/shop/store";

export type ProductCouponState = ReturnType<typeof useProductCoupon>;

/**
 * The buy-now dialog's coupon: one that applies by itself, or a typed one when it takes more off, both checked against `/checkout/product-quote`.
 * Only a code the quote applied reaches checkout (`appliedCode`), so a rejected code never blocks payment.
 * `productId` is known for a live diploma; other items resolve theirs from the catalog.
 * Guests see the coupon priced too (the quote needs no session); paying asks them to sign in, and the quote is
 * asked again for the account then, since some coupons depend on it (one use each, first purchase, personal).
 */
export function useProductCoupon(item: ShopItem, productId: string | null, initialCode: string | null = null) {
  const [code, setCode] = useState<string | null>(initialCode);
  const authStatus = useAuthStore((state) => state.status);
  const signedIn = authStatus === "authenticated";
  // A bundle travels as a package-kind item with its own slug.
  const auto = useAutoDiscount(item.slug && item.kind === "package" ? "bundle" : item.kind, item.slug ?? catalogSlug(item), item.priceAmount);
  const wanted = Boolean(code) || auto !== null;
  const quote = useQuery({
    queryKey: ["checkout", "product-quote", item.kind, item.id, productId, item.cohortId ?? null, code, signedIn],
    queryFn: async ({ signal }) =>
      quoteProduct(
        { product_id: productId ?? (await resolveCatalogProductId(item)), quantity: 1, coupon_code: code, cohort_id: item.kind === "live_diploma" ? (item.cohortId ?? null) : null },
        { signal },
      ),
    // Once the session is known, so a signed-in customer isn't priced as a guest first.
    enabled: wanted && authStatus !== "loading",
    staleTime: 60_000,
    retry: (count, error) => !(error instanceof ApiError && error.status === 401) && count < 1,
  });
  const expired = quote.error instanceof ApiError && quote.error.status === 401;
  // An expired session the refresh couldn't renew: sign in again over the dialog.
  const needsSignIn = Boolean(code) && expired;
  const coupon = quote.data?.coupon ?? null;
  const applied = coupon?.status === "applied" ? coupon : null;
  // Before the quote answers (or if it can't), the discount the page already shows. Checkout checks the code
  // again, and refuses rather than charge more.
  const shown = applied ? { code: applied.code, auto: applied.source === "auto", minor: applied.discount_amount_minor } : quote.data || !auto ? null : { code: auto.coupon.code, auto: true, minor: auto.discountMinor };
  const status = coupon?.requested_status ?? coupon?.status ?? "invalid";
  return {
    code,
    setCode,
    quote,
    checking: wanted && quote.isPending,
    applied: shown,
    appliedCode: shown?.code ?? null,
    /** In major units, like `ShopItem.priceAmount`. */
    discount: shown ? shown.minor / 100 : 0,
    needsSignIn,
    rejected: code && quote.data && status !== "applied" ? couponProblem(status, "هذا الكوبون لا يشمل هذا المنتج.") : null,
    /** A guest's code that didn't apply may be a coupon made for their account. */
    mayNeedAccount: Boolean(code) && !signedIn && status === "invalid",
  };
}

export function PayDialogCoupon({ state, disabled }: { state: ProductCouponState; disabled?: boolean }) {
  const { code, setCode, quote, applied, discount, rejected, needsSignIn, mayNeedAccount, checking } = state;
  const signIn = (
    <button
      type="button"
      className="ma-link font-semibold"
      onClick={() => requestSignIn({ title: "سجّل الدخول لتطبيق الكوبون", surface: "pay_dialog_coupon" })}
    >
      تسجيل الدخول
    </button>
  );
  const message = !code ? null : needsSignIn ? (
    <>انتهت جلستك. {signIn} لتطبيق الكوبون.</>
  ) : checking ? (
    "جارٍ التحقق من الكوبون…"
  ) : quote.isError ? (
    "تعذّر التحقق من الكوبون. حاول مرة أخرى."
  ) : rejected ? (
    <>
      {rejected}
      {mayNeedAccount ? <> إن كان الكوبون مخصّصاً لحسابك: {signIn}</> : null}
    </>
  ) : null;
  return (
    <CouponBox
      code={code}
      message={message}
      disabled={disabled}
      compact
      onApply={(next) => setCode(next.toUpperCase())}
      onRemove={() => setCode(null)}
      applied={applied ? { code: applied.code, auto: applied.auto, discount: <Money amount={discount} /> } : null}
    />
  );
}
