import "server-only";

import { cache } from "react";

import { isIndexable } from "@/config/env";
import { apiRequest } from "@/lib/api/client";
import type { SuccessResponse } from "@/lib/api/operation-types";
import { cachedRead } from "@/lib/api/server-cache";

import { DEFAULT_AD_PIXELS, type AdPixel } from "./config";

type Response = SuccessResponse<"live_ad_pixels_api_v1_ad_pixels_get">;

/** An admin save refreshes the whole storefront; this is only the longest a missed refresh can last. */
const read = cachedRead(300, ["ad-pixels"]);

/** The pixels to load, read once per request in the root layout. Staging and previews load none. */
export const getAdPixels = cache(async (): Promise<AdPixel[]> => {
  if (!isIndexable()) return [];
  try {
    return (await apiRequest<Response>("GET", "/api/v1/ad-pixels", read)).items;
  } catch (error) {
    console.error("[ad-pixels] request failed", error);
    return DEFAULT_AD_PIXELS;
  }
});
