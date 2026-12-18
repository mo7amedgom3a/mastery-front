import "server-only";

import type { Route } from "next";

import { getCatalogProduct } from "@/lib/api/catalog";
import { cachedRead } from "@/lib/api/server-cache";

import { canonicalProductHref } from "../model/mappers-b2c";

/**
 * Where a product addressed by an old slug lives now, or null. Staff can change a product's type (a live
 * diploma back into a diploma, say); the API answers the old slug with the product under its new slug.
 */
export async function movedProductHref(slug: string): Promise<Route | null> {
  let dto;
  try {
    dto = await getCatalogProduct(slug, cachedRead(300, [slug]));
  } catch {
    return null;
  }
  const { product_type: type, slug: current } = dto.product;
  if (!current || current === slug) return null;
  if (type !== "course" && type !== "diploma" && type !== "live_diploma") return null;
  const number = Number(/-(\d+)$/.exec(current)?.[1] ?? 0);
  if (type !== "live_diploma" && !number) return null;
  return canonicalProductHref(type, current, type === "course" ? "course" : "diploma", number);
}
