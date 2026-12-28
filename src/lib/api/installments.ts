import { queryOptions } from "@tanstack/react-query";

import { customerRequest, withAuthCookies, type AuthenticatedRequestOptions } from "@/lib/api/customers";
import type { RequestBody, SuccessResponse } from "@/lib/api/operation-types";

/** Direct installments: a price split into monthly card payments, collected by the academy through Stripe. */

type QuoteOperation = "quote_installments_api_v1_installments_quote_post";
type CheckoutOperation = "buy_in_installments_api_v1_installments_checkout_post";
type MineOperation = "my_installments_api_v1_installments_me_get";
type OneOperation = "my_installment_contract_api_v1_installments_me__contract_id__get";
type CardOperation = "change_card_api_v1_installments_me__contract_id__card_post";

export type InstallmentQuoteRequest = RequestBody<QuoteOperation>;
export type InstallmentQuote = SuccessResponse<QuoteOperation>;
export type InstallmentOption = NonNullable<InstallmentQuote["options"]>[number];
export type InstallmentCheckoutRequest = RequestBody<CheckoutOperation>;
export type InstallmentContract = SuccessResponse<OneOperation>;
export type InstallmentPayment = InstallmentContract["installments"][number];

/** The plans offered for a product or a subscription plan, with every amount and date. Guests may ask too. */
export function quoteInstallments(body: InstallmentQuoteRequest, options?: AuthenticatedRequestOptions): Promise<InstallmentQuote> {
  return customerRequest("POST", "/api/v1/installments/quote", { ...withAuthCookies(options), body });
}

/** Opens Stripe's page for the first payment; the card is kept for the rest. */
export function createInstallmentCheckout(body: InstallmentCheckoutRequest, idempotencyKey: string): Promise<SuccessResponse<CheckoutOperation>> {
  return customerRequest("POST", "/api/v1/installments/checkout", {
    ...withAuthCookies(),
    headers: { "Idempotency-Key": idempotencyKey },
    body,
  });
}

/** Stripe's page for another card. It pays what is left, and a late payment as soon as it is saved. */
export function openInstallmentCardPage(contractId: string, body: RequestBody<CardOperation>): Promise<SuccessResponse<CardOperation>> {
  return customerRequest("POST", "/api/v1/installments/me/{contract_id}/card", {
    ...withAuthCookies(),
    path: { contract_id: contractId },
    body,
  });
}

function listMine(): Promise<SuccessResponse<MineOperation>> {
  return customerRequest("GET", "/api/v1/installments/me", withAuthCookies());
}

function getMine(contractId: string): Promise<InstallmentContract> {
  return customerRequest("GET", "/api/v1/installments/me/{contract_id}", { ...withAuthCookies(), path: { contract_id: contractId } });
}

export const installmentKeys = {
  all: ["installments"] as const,
  mine: () => [...installmentKeys.all, "mine"] as const,
  one: (contractId: string) => [...installmentKeys.all, "one", contractId] as const,
};

export const installmentQueries = {
  mine: () => queryOptions({ queryKey: installmentKeys.mine(), queryFn: listMine }),
  one: (contractId: string) => queryOptions({ queryKey: installmentKeys.one(contractId), queryFn: () => getMine(contractId) }),
};
