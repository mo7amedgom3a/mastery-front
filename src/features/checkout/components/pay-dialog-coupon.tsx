"use client";

import { useQuery } from "@tanstack/react-query";
import { TicketPercent, X } from "lucide-react";
import { useId, useState } from "react";

import { Money } from "@/components/shop/money";
import { routes } from "@/config/routes";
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
 * The quote belongs to an account: a guest (or an expired session) is asked to sign in instead of
 * seeing a failed check.
 */
export function useProductCoupon(item: ShopItem, productId: string | null, initialCode: string | null = null) {
  const [code, setCode] = useState<string | null>(initialCode);
  const authStatus = useAuthStore((state) => state.status);
  const quote = useQuery({
    queryKey: ["checkout", "product-quote", item.kind, item.id, productId, code],
    queryFn: async ({ signal }) =>
      quoteProduct(
        { product_id: productId ?? (await resolveCatalogProductId(item)), quantity: 1, coupon_code: code },
        { signal },
      ),
    enabled: Boolean(code) && authStatus === "authenticated",
    staleTime: 60_000,
    retry: (count, error) => !(error instanceof ApiError && error.status === 401) && count < 1,
  });
  const expired = quote.error instanceof ApiError && quote.error.status === 401;
  const needsSignIn = Boolean(code) && (authStatus === "unauthenticated" || expired);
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
  };
}

export function PayDialogCoupon({ state, disabled }: { state: ProductCouponState; disabled?: boolean }) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const { code, setCode, quote, appliedCode, discount, rejected, needsSignIn } = state;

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
        {needsSignIn ? (
          <span className="text-fg-muted">
            سجّل الدخول لتطبيق الكوبون.{" "}
            <a
              className="ma-link font-semibold"
              href={routes.loginThen(typeof window === "undefined" ? "/" : window.location.pathname + window.location.search)}
            >
              تسجيل الدخول
            </a>
          </span>
        ) : null}
        {!needsSignIn && quote.isFetching && !quote.data ? <span className="text-fg-muted">جارٍ التحقق من الكوبون…</span> : null}
        {!needsSignIn && quote.isError ? <span className="text-fg-muted">تعذّر التحقق من الكوبون. حاول مرة أخرى.</span> : null}
        {rejected ? <span className="text-fg-muted">{rejected}</span> : null}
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
