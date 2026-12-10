/**
 * Pre-resized image variants on R2, served by the `mastery-media` Worker at static.emasteryacademy.com.
 *
 * Remote covers and portraits are resized once, ahead of time, by `scripts/image-variants.ts` and
 * stored as WebP under a key that spells out the source: `img/w640/<host>/<path>.webp`. The page then
 * links that file directly, so no request goes through `/_next/image` and no Cloudflare Images
 * transformation is used (the free plan stops at 5,000 a month, after which new covers broke).
 *
 * A variant that doesn't exist yet (an image added since the last generator run) is answered by the
 * media Worker with a redirect to the original, so a new cover shows at full size rather than not
 * at all. Shared by the image loader and the generator, so both build the same keys. Keep this file
 * free of imports and non-erasable TypeScript: Node runs it directly for the generator.
 */

/** Widths that exist for every source; a request is served by the next one up. */
export const VARIANT_WIDTHS = [256, 384, 640, 828, 1080, 1280, 1920] as const;

export const VARIANT_PREFIX = "img";
export const VARIANT_QUALITY = 75;
export const DEFAULT_MEDIA_BASE_URL = "https://static.emasteryacademy.com";

/** Legacy LMS buckets on S3, by path prefix. */
const LEGACY_S3_HOST = "s3.eu-west-1.amazonaws.com";
const LEGACY_S3_BUCKETS = ["course", "curriculum", "consultant", "category", "instructor", "trainer", "b2blogos"].map(
  (bucket) => `/${bucket}.emasteryacademy.com/`,
);
/** Course Studio uploads on the AWS app buckets (older rows), under catalog/assets/. */
const ASSET_BUCKET_HOSTS = [
  "mastery-b2c-prod-app-844339186365.s3.us-east-1.amazonaws.com",
  "mastery-bucket-1234.s3.us-east-1.amazonaws.com",
];
/** The public R2 bucket itself: Course Studio, blog and lab originals. */
const MEDIA_HOST = "static.emasteryacademy.com";

/** Whether a source is one this pipeline resizes. Anything else is linked as it is. */
export function isVariantSource(url: URL): boolean {
  if (url.protocol !== "https:") return false;
  if (url.hostname === LEGACY_S3_HOST) return LEGACY_S3_BUCKETS.some((prefix) => url.pathname.startsWith(prefix));
  if (ASSET_BUCKET_HOSTS.includes(url.hostname)) return url.pathname.startsWith("/catalog/assets/");
  // Variants live in the same bucket; never resize a variant again.
  if (url.hostname === MEDIA_HOST) return !url.pathname.startsWith(`/${VARIANT_PREFIX}/`);
  return false;
}

/** The smallest variant at least as wide as asked for (the widest one past the top). */
export function variantWidth(width: number): number {
  return VARIANT_WIDTHS.find((candidate) => candidate >= width) ?? VARIANT_WIDTHS[VARIANT_WIDTHS.length - 1];
}

/**
 * The R2 object key, decoded (what the Worker looks up after decoding the request path). The
 * source's query string is dropped: these objects are addressed by path alone.
 */
export function variantKey(source: URL, width: number): string {
  let path = source.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
    // A malformed escape stays as it is; the key still matches the request path.
  }
  return `${VARIANT_PREFIX}/w${variantWidth(width)}/${source.hostname}${path}.webp`;
}

/** The public URL of a variant (the source path keeps its own escaping). */
export function variantUrl(source: URL, width: number, base: string = DEFAULT_MEDIA_BASE_URL): string {
  return `${base.replace(/\/+$/, "")}/${VARIANT_PREFIX}/w${variantWidth(width)}/${source.hostname}${source.pathname}.webp`;
}

/** The original behind a variant key or path, or null when it isn't one (or not an allowed source). */
export function sourceOfVariant(keyOrPath: string): URL | null {
  const match = /^\/?img\/w(\d{2,4})\/([^/]+)(\/.+)\.webp$/.exec(keyOrPath);
  if (!match) return null;
  let source: URL;
  try {
    source = new URL(`https://${match[2]}${match[3]}`);
  } catch {
    return null;
  }
  return isVariantSource(source) ? source : null;
}
