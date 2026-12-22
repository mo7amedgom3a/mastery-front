import "server-only";

import type { Route } from "next";

import { ApiError, apiFetch } from "@/lib/api/client";
import { productHref } from "@/lib/catalog/product-href";

/** `GET /api/v1/catalog/legacy-urls/resolve`: a published product, or a fixed storefront path. */
type LegacyTarget = { product_type: string | null; slug: string | null; path: string | null };

/**
 * Where an old-site link (e.g. `/courses/course?coursetitle=MLTD&id=398`) goes now, as staff set it per
 * product in the admin (or the product built from the old LMS id). Null when the link is unknown or the
 * API can't answer: the caller then sends the visitor somewhere sensible itself.
 */
export async function resolveLegacyUrl(url: string): Promise<Route | null> {
  try {
    const target = await apiFetch<LegacyTarget>("/api/v1/catalog/legacy-urls/resolve", {
      query: { url },
      // Any path that 404s is asked about: an unbounded key space, so never kept in the fetch cache.
      cache: "no-store",
    });
    if (target.product_type && target.slug) return productHref({ product_type: target.product_type, slug: target.slug });
    // Only a path on this site: never an open redirect.
    if (target.path && /^\/(?!\/)/.test(target.path)) return target.path as Route;
    return null;
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) console.error("[api] legacy link lookup failed", error);
    return null;
  }
}
