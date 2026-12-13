import type { TamaraOptionsResponse } from "@/lib/api/commerce";

/**
 * Countries Tamara can be used in. The backend lists the enabled ones (`supported_countries` on
 * `GET /payments/tamara/options`, the default first); this adds what the UI needs for each: the
 * flag, the mobile format and the currency's Arabic name. A country the backend enables but this
 * list lacks is not offered.
 */
export type TamaraMarket = {
  code: string;
  dial: string;
  nameAr: string;
  currency: string;
  currencyAr: string;
  flag: string;
  /** National mobile number without the leading 0. */
  mobilePattern: RegExp;
  placeholder: string;
  mobileHint: string;
};

export const TAMARA_MARKETS: Record<string, TamaraMarket> = {
  SA: {
    code: "SA",
    dial: "966",
    nameAr: "السعودية",
    currency: "SAR",
    currencyAr: "الريال السعودي",
    flag: "/icons/flags/sa.svg",
    mobilePattern: /^5\d{8}$/,
    placeholder: "5XXXXXXXX",
    mobileHint: "أدخل رقم جوال سعودي من 9 أرقام يبدأ بـ 5.",
  },
  AE: {
    code: "AE",
    dial: "971",
    nameAr: "الإمارات",
    currency: "AED",
    currencyAr: "الدرهم الإماراتي",
    flag: "/icons/flags/ae.svg",
    mobilePattern: /^5[0234568]\d{7}$/,
    placeholder: "5XXXXXXXX",
    mobileHint: "أدخل رقم جوال إماراتي من 9 أرقام يبدأ بـ 5.",
  },
};

/** Shown before the first options response arrives. */
const FALLBACK_CODES = ["SA", "AE"];

/** The enabled markets, in the backend's order (default first). */
export function tamaraMarkets(options: TamaraOptionsResponse | undefined): TamaraMarket[] {
  const codes = options?.supported_countries?.length
    ? options.supported_countries.map((country) => country.country_code)
    : FALLBACK_CODES;
  return codes.map((code) => TAMARA_MARKETS[code.toUpperCase()]).filter((market): market is TamaraMarket => !!market);
}

/** A profile phone split into an enabled market and its national mobile, when it is one. */
export function mobileFrom(
  phone: string | null | undefined,
  markets: readonly TamaraMarket[],
): { market: TamaraMarket; mobile: string } | null {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  for (const market of markets) {
    if (digits.startsWith(market.dial)) {
      const mobile = digits.slice(market.dial.length);
      if (market.mobilePattern.test(mobile)) return { market, mobile };
    }
  }
  // A local number ("05…"): the first market whose format it matches.
  const local = digits.replace(/^0/, "");
  const market = markets.find((candidate) => candidate.mobilePattern.test(local));
  return market ? { market, mobile: local } : null;
}
