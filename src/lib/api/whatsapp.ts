import { queryOptions } from "@tanstack/react-query";

import { customerRequest, withAuthCookies, type AuthenticatedRequestOptions } from "@/lib/api/customers";

/** Where the academy writes to the customer on WhatsApp, and what about. */
export type WhatsappPreferences = {
  /** With its country code; the account's phone when none was saved for WhatsApp. */
  number: string | null;
  /** Payments, tickets and live diploma dates. On unless the customer turns it off. */
  service: boolean;
  /** Offers. Off unless the customer turns it on. */
  offers: boolean;
};

const path = "/api/v1/me/whatsapp";

export const whatsappKeys = { preferences: () => ["whatsapp", "preferences"] as const };

/** Changes what is given and keeps the rest. */
export function saveWhatsappPreferences(changes: Partial<{ number: string; service: boolean; offers: boolean }>): Promise<WhatsappPreferences> {
  return customerRequest<WhatsappPreferences>("PUT", path, { ...withAuthCookies(), body: changes });
}

export const whatsappQueries = {
  preferences: () =>
    queryOptions({
      queryKey: whatsappKeys.preferences(),
      queryFn: ({ signal }) => customerRequest<WhatsappPreferences>("GET", path, withAuthCookies({ signal } satisfies AuthenticatedRequestOptions)),
      staleTime: 60_000,
    }),
};
