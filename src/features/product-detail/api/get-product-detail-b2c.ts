import "server-only";

import { cache } from "react";

import { getCatalogProduct, getCatalogRelatedResources } from "@/lib/api/catalog";
import { ApiError } from "@/lib/api/client";
import { getInstructorNames } from "@/lib/api/instructor-names";
import { getProductContent } from "@/lib/api/product-content";
import { getProductRecommendations } from "@/lib/api/recommendations";
import { cachedRead, freshRead, valueOf } from "@/lib/api/server-cache";

import { detailRails } from "../model/mappers";
import { introVideoSource, mapB2CProductDetail } from "../model/mappers-b2c";
import type { ProductDetailData } from "../model/types";
import { getCatalogIndex } from "./get-catalog-index";
import { verifyIntroVideo } from "./intro-video";

/** Items asked of each recommendation list; two rails of 8 are filled from both after dedupe. */
const RAIL_SOURCE_LIMIT = 16;

/** Keep in sync with the detail pages' `revalidate`. */
const PRODUCT_REVALIDATE_SECONDS = 300;

/**
 * The B2C course/diploma with this numeric id, mapped for the storefront page; null when it doesn't
 * exist. B2C is the source of truth (units/lessons, trainer, price); the published Course Studio page
 * is read by B2C product ID. `preview` (the admin Studio) reads fresh, uncached data.
 */
export const getB2CProductDetail = cache(
  async (id: number, kind: "course" | "diploma", preview = false): Promise<ProductDetailData | null> => {
    const tag = `${kind}-${id}`;
    const options = preview ? freshRead([tag]) : cachedRead(PRODUCT_REVALIDATE_SECONDS, [tag]);

    let dto;
    try {
      dto = await getCatalogProduct(`${kind}-${id}`, options);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return null;
      }
      throw error;
    }

    const resourceId = dto.product.resource_id;
    // The rails are extras: any of these failing leaves them empty, never the page.
    const [content, related, recommended, catalog, instructors] = await Promise.allSettled([
      getProductContent(dto.product.product_id, options).catch(() => null),
      resourceId ? getCatalogRelatedResources(resourceId, { limit: RAIL_SOURCE_LIMIT }, options) : null,
      getProductRecommendations(`${kind}-${id}`, { limit: RAIL_SOURCE_LIMIT }, options),
      getCatalogIndex(),
      // Shared across every product page, like the catalog index.
      getInstructorNames(cachedRead(PRODUCT_REVALIDATE_SECONDS, ["catalog-index"])),
    ]);
    const studio = valueOf(content, `${tag} page`);
    const data = mapB2CProductDetail(dto, id, studio);
    data.product.introVideo = await verifyIntroVideo(introVideoSource(dto, studio), preview);
    return {
      ...data,
      ...detailRails({
        kind,
        id,
        related: valueOf(related, `${tag} related`)?.items ?? [],
        recommended: valueOf(recommended, `${tag} recommendations`)?.items ?? [],
        catalog: valueOf(catalog, "catalog index"),
        instructors: valueOf(instructors, "instructor names"),
      }),
    };
  },
);
