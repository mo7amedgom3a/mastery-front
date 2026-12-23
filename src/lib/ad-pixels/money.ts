export type Money = { value: number; currency: string };

/** Units per US dollar. Both currencies are pegged; these are Tamara's two markets. */
const USD_PEGS: Record<string, number> = { USD: 1, SAR: 3.75, AED: 3.6725 };

/**
 * An amount as the ad platforms should see it: in US dollars, so campaigns compare across payment
 * methods. `amountUsd` (the API's figure, at the rate the order was priced at) wins over the pegs.
 */
export function inDollars(amountMinor: number, currency: string, amountUsd?: number | null): Money {
  if (amountUsd !== undefined && amountUsd !== null) return { value: amountUsd, currency: "USD" };
  const code = currency.toUpperCase();
  const peg = USD_PEGS[code];
  // An unknown currency keeps its own code: the platform converts it, and the value is never wrong.
  if (!peg) return { value: amountMinor / 100, currency: code };
  return { value: Math.round(amountMinor / peg) / 100, currency: "USD" };
}
