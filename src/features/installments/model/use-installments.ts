"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import type { CheckoutTarget } from "@/features/checkout/api/use-start-checkout";
import { ApiError } from "@/lib/api/client";
import { installmentKeys, quoteInstallments } from "@/lib/api/installments";
import { useAuthStore } from "@/lib/auth/store";

/** The country decides the currency of every payment; "ZZ" stands for any other country (US dollars). */
export const INSTALLMENT_COUNTRIES = [
  { code: "SA", currency: "SAR", label: "ريال سعودي" },
  { code: "AE", currency: "AED", label: "درهم إماراتي" },
  { code: "ZZ", currency: "USD", label: "دولار أمريكي" },
] as const;

export type InstallmentsOf = { productId: () => Promise<string> } | { planId: string };

export type InstallmentsState = ReturnType<typeof useInstallments>;

/**
 * Direct installments as a third way to pay: the plans offered for this item, the one picked and the customer's
 * consent. `itemKey` names the item in the cache. The consent belongs to one plan, total and text: when any of
 * them changes, the box is empty again.
 */
export function useInstallments({ of, itemKey, couponCode, enabled }: { of: InstallmentsOf; itemKey: string; couponCode: string | null; enabled: boolean }) {
  const authStatus = useAuthStore((state) => state.status);
  const [chosen, setChosen] = useState(false);
  const [country, setCountry] = useState<string | null>(null);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [acceptedFor, setAcceptedFor] = useState<string | null>(null);

  const query = useQuery({
    queryKey: [...installmentKeys.all, "quote", itemKey, couponCode, country, authStatus],
    queryFn: async ({ signal }) =>
      quoteInstallments(
        {
          ...("planId" in of ? { plan_id: of.planId } : { product_id: await of.productId() }),
          coupon_code: couponCode,
          country_code: country,
        },
        { signal },
      ),
    // Once the session is known: the account decides the currency and the coupon.
    enabled: enabled && authStatus !== "loading",
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    // A product installments can't be offered for is simply not offered.
    retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 1,
  });

  const quote = query.data ?? null;
  const options = enabled ? (quote?.options ?? []) : [];
  const option = options.find((candidate) => candidate.template_id === templateId) ?? options[0] ?? null;
  const selected = chosen && option !== null;
  const agreement = option && quote ? [option.template_id, quote.total_amount_minor, quote.currency_code, quote.terms_version].join("|") : null;
  const accepted = agreement !== null && acceptedFor === agreement;

  return {
    quote,
    options,
    option,
    /** Installments are the way chosen to pay. */
    selected,
    select: () => setChosen(true),
    leave: () => setChosen(false),
    pick: setTemplateId,
    setCountry,
    accepted,
    accept: (yes: boolean) => setAcceptedFor(yes ? agreement : null),
    stale: query.isPlaceholderData || query.isFetching,
    ready: selected && accepted && !query.isFetching && !quote?.blocked_reason,
    refresh: () => void query.refetch(),
    /** What `useStartCheckout` needs; null until the customer agreed. */
    target: (returnTo?: string | null): CheckoutTarget | null =>
      option && quote?.currency_code && accepted
        ? {
            mode: "installments",
            of,
            templateId: option.template_id,
            couponCode: quote.coupon?.status === "applied" ? quote.coupon.code : null,
            countryCode: country,
            consent: { accepted: true, terms_version: quote.terms_version, total_minor: quote.total_amount_minor, currency: quote.currency_code },
            returnTo,
          }
        : null,
  };
}
