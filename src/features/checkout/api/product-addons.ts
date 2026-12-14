"use client";

import { useQuery } from "@tanstack/react-query";

import type { AddonOffersResponse } from "@/lib/api/certificates";
import { CHECKOUT_CURRENCY } from "@/lib/api/commerce";
import { catalogSlug } from "@/lib/shop/product-links";
import type { ShopItem } from "@/lib/shop/store";

import { isAddonCode, type AddonOfferDef } from "@/features/cart/model/addons";

/** Certificate add-ons (CPD, printed copy) one product offers, priced by the backend that charges them. */
async function fetchProductAddons(slug: string, signal: AbortSignal): Promise<AddonOfferDef[]> {
  const response = await fetch(`/api/b2c/catalog/certificate-addons?slugs=${encodeURIComponent(slug)}`, { signal });
  if (!response.ok) return [];
  const { items } = (await response.json()) as AddonOffersResponse;
  const entry = items.find((candidate) => candidate.slug === slug);
  return (entry?.addons ?? []).flatMap((offer) =>
    isAddonCode(offer.code) && offer.currency.toUpperCase() === CHECKOUT_CURRENCY
      ? [
          {
            code: offer.code,
            title: offer.title,
            description: offer.description ?? "",
            amount: offer.amount_minor / 100,
            requiresShipping: offer.requires_shipping,
          },
        ]
      : [],
  );
}

/** The buy-now dialog's add-on offers; none while loading or when the offers are unavailable. */
export function useProductAddons(item: ShopItem, enabled = true): AddonOfferDef[] {
  const slug = catalogSlug(item);
  const { data } = useQuery({
    enabled,
    queryKey: ["checkout", "product-addons", slug],
    queryFn: ({ signal }) => fetchProductAddons(slug, signal),
    staleTime: 60_000,
  });
  return data ?? [];
}
