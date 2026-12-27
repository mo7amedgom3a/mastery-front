import { queryOptions } from "@tanstack/react-query";

import type { CheckoutSessionResponse } from "@/lib/api/commerce";
import { customerRequest, withAuthCookies, type AuthenticatedRequestOptions } from "@/lib/api/customers";
import type { PathParams, QueryParams, RequestBody, SuccessResponse } from "@/lib/api/operation-types";

/** Buying something for another person, and opening it by its link (`/api/v1/gifts`, `/api/v1/me/gifts`). */

type CheckoutOperation = "buy_gift_api_v1_gifts_checkout_post";
type PreviewOperation = "preview_gift_api_v1_gifts_preview_post";
type AcceptOperation = "accept_gift_api_v1_gifts_accept_post";
type MineOperation = "my_gifts_api_v1_me_gifts_get";
type RecipientOperation = "change_gift_recipient_api_v1_me_gifts__gift_id__recipient_patch";

export type GiftCheckoutRequest = RequestBody<CheckoutOperation>;
export type GiftPreview = SuccessResponse<PreviewOperation>;
export type AcceptedGift = SuccessResponse<AcceptOperation>;
export type MyGift = SuccessResponse<MineOperation>["items"][number];
export type MyGifts = SuccessResponse<MineOperation>;
export type GiftId = PathParams<RecipientOperation>["gift_id"];

export function createGiftCheckout(body: GiftCheckoutRequest, idempotencyKey: string, options?: AuthenticatedRequestOptions): Promise<CheckoutSessionResponse> {
  return customerRequest("POST", "/api/v1/gifts/checkout", {
    ...withAuthCookies(options),
    headers: { "Idempotency-Key": idempotencyKey },
    body,
  });
}

/** The token goes in the body: it opens the gift, so it stays out of access logs. */
export function previewGift(token: string, options?: AuthenticatedRequestOptions): Promise<GiftPreview> {
  return customerRequest("POST", "/api/v1/gifts/preview", { ...withAuthCookies(options), body: { token } });
}

export function acceptGift(token: string, options?: AuthenticatedRequestOptions): Promise<AcceptedGift> {
  return customerRequest("POST", "/api/v1/gifts/accept", { ...withAuthCookies(options), body: { token } });
}

export function listMyGifts(query?: QueryParams<MineOperation>, options?: AuthenticatedRequestOptions): Promise<MyGifts> {
  return customerRequest("GET", "/api/v1/me/gifts", { ...withAuthCookies(options), query });
}

export function resendGift(giftId: GiftId, options?: AuthenticatedRequestOptions): Promise<MyGift> {
  return customerRequest("POST", `/api/v1/me/gifts/${encodeURIComponent(giftId)}/resend`, withAuthCookies(options));
}

export function changeGiftRecipient(giftId: GiftId, body: RequestBody<RecipientOperation>, options?: AuthenticatedRequestOptions): Promise<MyGift> {
  return customerRequest("PATCH", `/api/v1/me/gifts/${encodeURIComponent(giftId)}/recipient`, { ...withAuthCookies(options), body });
}

export const giftKeys = {
  all: ["gifts"] as const,
  mine: (page: number) => ["gifts", "mine", page] as const,
  order: (orderId: string) => ["gifts", "order", orderId] as const,
};

export const GIFTS_PAGE_SIZE = 20;

export const giftQueries = {
  mine: (page: number) =>
    queryOptions({
      queryKey: giftKeys.mine(page),
      queryFn: ({ signal }) => listMyGifts({ limit: GIFTS_PAGE_SIZE, offset: (page - 1) * GIFTS_PAGE_SIZE }, { signal }),
    }),
  /** The gifts an order paid for; empty for any other order. */
  ofOrder: (orderId: string) =>
    queryOptions({ queryKey: giftKeys.order(orderId), queryFn: ({ signal }) => listMyGifts({ order_id: orderId }, { signal }) }),
};
