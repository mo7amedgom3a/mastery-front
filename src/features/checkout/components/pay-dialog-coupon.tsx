"use client";

import { useQuery } from "@tanstack/react-query";
import { TicketPercent, X } from "lucide-react";
import { useId, useState } from "react";

import { Money } from "@/components/shop/money";
import { requestSignIn } from "@/features/auth/sign-in-gate/store";
import { ApiError } from "@/lib/api/client";
import { quoteProduct } from "@/lib/api/commerce";
import { useAuthStore } from "@/lib/auth/store";
import { resolveCatalogProductId } from "@/lib/shop/catalog-ids";
import type { ShopItem } from "@/lib/shop/store";

const STATUS_TEXT: Record<string, string> = {
  invalid: "الكود غير صحيح.",
  inactive: "هذا الكوبون غير مفعّل حالياً.",
  not_started: "هذا الكوبون لم يبدأ بعد.",
  expired: "انتهت صلاحية هذا الكوبون.",
  not_applicable: "هذا الكوبون لا يشمل هذا المنتج.",
  min_not_met: "السعر أقل من الحد الأدنى لهذا الكوبون.",
  limit_reached: "استُخدم هذا الكوبون بالحد الأقصى.",
  not_eligible: "هذا الكوبون غير متاح لحسابك.",
};

export type ProductCouponState = ReturnType<typeof useProductCoupon>;

/**
 * A coupon typed in the buy-now dialog, checked against `/checkout/product-quote`.
 * Only a code the quote applied reaches checkout (`appliedCode`), so a rejected code never blocks payment.
 * `productId` is known for a live diploma; other items resolve theirs from the catalog.
 * Guests see the coupon priced too (the quote needs no session); paying asks them to sign in, and the quote is
 * asked again for the account then, since some coupons depend on it (one use each, first purchase, personal).
 */
export function useProductCoupon(item: ShopItem, productId: string | null, initialCode: string | null = null) {
  const [code, setCode] = useState<string | null>(initialCode);
  const authStatus = useAuthStore((state) => state.status);
  const signedIn = authStatus === "authenticated";
  const quote = useQuery({
    queryKey: ["checkout", "product-quote", item.kind, item.id, productId, code, signedIn],
    queryFn: async ({ signal }) =>
      quoteProduct(
        { product_id: productId ?? (await resolveCatalogProductId(item)), quantity: 1, coupon_code: code },
        { signal },
      ),
    // Once the session is known, so a signed-in customer isn't priced as a guest first.
    enabled: Boolean(code) && authStatus !== "loading",
    staleTime: 60_000,
    retry: (count, error) => !(error instanceof ApiError && error.status === 401) && count < 1,
  });
  const expired = quote.error instanceof ApiError && quote.error.status === 401;
  // An expired session the refresh couldn't renew: sign in again over the dialog.
  const needsSignIn = Boolean(code) && expired;
  const coupon = code ? quote.data?.coupon ?? null : null;
  const applied = coupon?.status === "applied" ? coupon : null;
  return {
    code,
    setCode,
    quote,
    appliedCode: applied ? applied.code : null,
    /** In major units, like `ShopItem.priceAmount`. */
    discount: applied ? applied.discount_amount_minor / 100 : 0,
    needsSignIn,
    rejected: code && quote.data && !applied ? (STATUS_TEXT[coupon?.status ?? "invalid"] ?? STATUS_TEXT.invalid) : null,
    /** A guest's code that didn't apply may be a coupon made for their account. */
    mayNeedAccount: !signedIn && coupon?.status === "invalid",
  };
}

export function PayDialogCoupon({ state, disabled }: { state: ProductCouponState; disabled?: boolean }) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const { code, setCode, quote, appliedCode, discount, rejected, needsSignIn, mayNeedAccount } = state;
  const signIn = (
    <button
      type="button"
      className="ma-link font-semibold"
      onClick={() => requestSignIn({ title: "سجّل الدخول لتطبيق الكوبون", surface: "pay_dialog_coupon" })}
    >
      تسجيل الدخول
    </button>
  );

  if (!code) {
    return open ? (
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim()) setCode(draft.trim());
        }}
      >
        <label className="sr-only" htmlFor={inputId}>
          كود الخصم
        </label>
        <input
          id={inputId}
          className="ma-input min-w-0 flex-1"
          dir="ltr"
          autoComplete="off"
          autoFocus
          placeholder="SAVE20"
          value={draft}
          disabled={disabled}
          onChange={(event) => setDraft(event.target.value.toUpperCase())}
        />
        <button type="submit" className="ma-btn ma-btn--secondary ma-btn--sm" disabled={disabled || !draft.trim()}>
          تطبيق
        </button>
      </form>
    ) : (
      <button type="button" className="ma-link self-start text-sm" onClick={() => setOpen(true)} disabled={disabled}>
        لديك كود خصم؟
      </button>
    );
  }

  return (
    <div
      className={`flex items-start gap-3 rounded-control border border-dashed px-3 py-2 text-sm ${
        appliedCode ? "border-accent/60 bg-accent/10" : "border-line"
      }`}
      aria-live="polite"
    >
      <TicketPercent aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span>
          كوبون{" "}
          <bdi dir="ltr" className="font-bold">
            {code}
          </bdi>
          {appliedCode ? (
            <>
              {" "}
              — خصم <Money amount={discount} />
            </>
          ) : null}
        </span>
        {needsSignIn ? <span className="text-fg-muted">انتهت جلستك. {signIn} لتطبيق الكوبون.</span> : null}
        {!needsSignIn && quote.isFetching && !quote.data ? <span className="text-fg-muted">جارٍ التحقق من الكوبون…</span> : null}
        {!needsSignIn && quote.isError ? <span className="text-fg-muted">تعذّر التحقق من الكوبون. حاول مرة أخرى.</span> : null}
        {rejected ? <span className="text-fg-muted">{rejected}</span> : null}
        {mayNeedAccount ? <span className="text-fg-muted">إن كان الكوبون مخصّصاً لحسابك: {signIn}</span> : null}
      </div>
      <button
        type="button"
        className="ma-btn ma-btn--bare ma-btn--icon size-7"
        aria-label="إزالة الكوبون"
        disabled={disabled}
        onClick={() => {
          setCode(null);
          setDraft("");
        }}
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
