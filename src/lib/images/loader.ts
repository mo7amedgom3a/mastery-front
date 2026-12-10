"use client";

import type { ImageLoaderProps } from "next/image";

import { DEFAULT_MEDIA_BASE_URL, isVariantSource, variantUrl } from "./variants";

const MEDIA_BASE_URL = process.env.NEXT_PUBLIC_MEDIA_BASE_URL?.trim() || DEFAULT_MEDIA_BASE_URL;

/**
 * The site's `next/image` loader (next.config.ts `images.loaderFile`). Remote covers and portraits
 * point at their pre-resized WebP on R2 (see `variants.ts`), so `/_next/image` and Cloudflare
 * Images are never used. Other sources are small enough to link as they are: files under `public/`
 * and hosts outside the pipeline (YouTube thumbnails, the video CDN).
 */
export default function imageLoader({ src, width }: ImageLoaderProps): string {
  if (src.startsWith("/") && !src.startsWith("//")) {
    // A fragment keeps each srcset entry distinct without changing the file that is fetched.
    return `${src}#w=${width}`;
  }
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return src;
  }
  return isVariantSource(url) ? variantUrl(url, width, MEDIA_BASE_URL) : src;
}
