"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import type { CheckoutPayment } from "@/features/checkout/api/use-start-checkout";
import { commerceQueries } from "@/lib/api/commerce";
import { customerQueries } from "@/lib/api/customers";
import { useAuthStore } from "@/lib/auth/store";
import { trackPaymentMethod } from "@/lib/observability/behavior";
import type { PaymentMethodId } from "@/lib/shop/contract";

import { mobileFrom, tamaraMarkets, type TamaraMarket } from "../model/tamara-markets";
import { tamaraUnavailableReason, type TamaraState } from "./payment-method-picker";

/**
 * Card (Stripe) or Tamara, for an amount in the catalog currency (the cart total, or one product's
 * price). Tamara's eligibility, local-currency amount, supported countries and widget key come
 * from the backend for that amount and the chosen country, so they follow every change. The
 * country and mobile start from the profile's phone when it is from a supported country.
 *
 * `oneTime`: a purchase the card page can take in the buyer's own currency. A customer with a Saudi or Emirati
 * number then starts on Tamara when it can take the amount, and by card pays the local amount shown here
 * (`cardLocal`) instead of one Stripe converts with its markup.
 * `first`: the way to start on instead, when the last one did not work.
 */
export function usePaymentChoice(total: { amount: number; currency: string } | undefined, { oneTime = false, first }: { oneTime?: boolean; first?: PaymentMethodId } = {}) {
  const signedIn = useAuthStore((state) => state.status === "authenticated");
  const [chosen, setChosen] = useState<PaymentMethodId | null>(null);
  const [typedPhone, setTypedPhone] = useState<string | null>(null);
  const [chosenCountry, setChosenCountry] = useState<string | null>(null);

  const me = useQuery({ ...customerQueries.me(), enabled: signedIn });
  const totalMinor = total ? Math.round(total.amount * 100) : 0;

  // Without a choice, the profile phone's country, else the backend's default market.
  const profile = mobileFrom(me.data?.phone, tamaraMarkets(undefined));
  const country = chosenCountry ?? profile?.market.code;
  const options = useQuery({
    ...commerceQueries.tamaraOptions(totalMinor, country),
    enabled: totalMinor > 0,
    placeholderData: keepPreviousData,
  });
  const tamara: TamaraState = options.data
    ? { status: "ready", options: options.data }
    : options.isError
      ? { status: "error" }
      : { status: "loading" };
  const tamaraReady = tamara.status === "ready" && tamaraUnavailableReason(tamara) === null;

  const markets = tamaraMarkets(options.data);
  const market: TamaraMarket | undefined =
    markets.find((candidate) => candidate.code === (country ?? options.data?.country_code)) ?? markets[0];
  const profileMobile = profile && market && profile.market.code === market.code ? profile.mobile : "";
  const phone = typedPhone ?? profileMobile;
  const phoneValid = !!market && market.mobilePattern.test(phone);
  // After a country switch the previous country's options stay on screen until the new ones load.
  const optionsStale = !!market && tamara.status === "ready" && tamara.options.country_code !== market.code;

  // Tamara stops being an option when the amount leaves its limits: fall back to card.
  const wanted: PaymentMethodId = chosen ?? first ?? (oneTime && profile ? "tamara" : "card");
  const method: PaymentMethodId = wanted === "tamara" && !tamaraReady ? "card" : wanted;
  const local = options.data;
  // Outside Tamara's limits, or while it is down, the amount still holds for a card.
  const cardLocal =
    oneTime && profile && local && !options.isPlaceholderData && local.country_code === profile.market.code && local.reason !== "not_configured"
      ? { amount: local.amount, currency: profile.market.currency }
      : null;
  const payment: CheckoutPayment =
    method === "tamara" && market ? { provider: "tamara", phone: `+${market.dial}${phone}` } : { provider: "stripe", ...(cardLocal ? { payCurrency: cardLocal.currency } : {}) };

  return {
    method,
    setMethod: (next: PaymentMethodId) => {
      setChosen(next);
      trackPaymentMethod(next, total?.amount, total?.currency);
    },
    /** What the card is charged, when that isn't the catalog's dollars. */
    cardLocal,
    tamara,
    tamaraReady,
    /** The options with a widget key, when Tamara can take this amount; for `TamaraWidget`. */
    widgetOptions:
      tamaraReady && !optionsStale && tamara.status === "ready" && tamara.options.public_key
        ? { ...tamara.options, public_key: tamara.options.public_key }
        : null,
    markets,
    market,
    setCountry: (code: string) => {
      if (code === market?.code) return;
      setChosenCountry(code);
      setTypedPhone(null);
    },
    /** The shown options are still the previous country's: don't show its amount or pay yet. */
    optionsStale,
    phone,
    setPhone: setTypedPhone,
    phoneError: market && phone.length >= 9 && !phoneValid ? market.mobileHint : null,
    /** The chosen method can't pay yet (Tamara without a valid mobile). */
    incomplete: method === "tamara" && (!phoneValid || optionsStale),
    payment,
  };
}
