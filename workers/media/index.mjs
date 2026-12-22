// Public media Worker: serves the R2 bucket `mastery-public-bucket` (Course Studio, blog and lab
// images) at https://static.emasteryacademy.com and keeps responses in the Cloudflare edge cache.
//
// Object keys are written once by the backend (`<prefix>/<owner>/<uuid>.<ext>`) and never
// overwritten, so a found object is cached as immutable for a year. Misses are cached briefly so a
// broken link doesn't hit R2 on every view. Only GET/HEAD are served; uploads go to R2 directly
// through presigned URLs from the API.
//
// `img/w<width>/<host>/<path>.webp` are pre-resized covers (scripts/image-variants.ts, linked by the
// storefront's image loader). One that hasn't been generated yet redirects to its original, briefly,
// so a new cover shows at full size until the next generator run writes the variant.

import { sourceOfVariant } from "../../src/lib/images/variants.ts";

const IMMUTABLE = "public, max-age=31536000, immutable";

// SEC-18: stored objects are served with their stored content type, so an uploaded SVG or HTML file
// would run script on this origin when opened directly. Every response gets a CSP that allows no
// script (sandboxed, an opaque origin) and nosniff; anything that isn't a raster image, video,
// audio or PDF is also a download. The CSP only applies when a file is opened as a page: <img>,
// <video> and fetch() uses elsewhere are unaffected.
const MEDIA_CSP = "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox";
/** Types shown inline. Others (SVG, HTML, XML, JSON, unknown) are sent as attachments. */
const INLINE_TYPE = /^(?:image\/(?:png|jpeg|webp|avif|gif)|video\/[a-z0-9.+-]+|audio\/[a-z0-9.+-]+|application\/pdf)$/;
const NOT_FOUND = "public, max-age=60";
const VARIANT_PENDING = "public, max-age=300";

/** @param {string} pathname */
function objectKey(pathname) {
  let key;
  try {
    key = decodeURIComponent(pathname.replace(/^\/+/, ""));
  } catch {
    return null;
  }
  if (!key || key.length > 1024 || key.includes("..") || key.startsWith("_")) return null;
  return key;
}

/**
 * @param {Headers} headers
 * @param {boolean} [stored] a stored object (the download rule applies), not a 404 or redirect
 */
function withCommonHeaders(headers, stored = false) {
  headers.set("access-control-allow-origin", "*");
  headers.set("x-content-type-options", "nosniff");
  headers.set("timing-allow-origin", "*");
  return withContentSecurity(headers, stored);
}

/**
 * The CSP and download rule for a response's content type. Chrome's PDF viewer refuses to render
 * inside a CSP sandbox, so PDFs (which run no script on this origin) get no CSP.
 * @param {Headers} headers
 * @param {boolean} stored
 */
function withContentSecurity(headers, stored) {
  const type = (headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (type === "application/pdf") headers.delete("content-security-policy");
  else headers.set("content-security-policy", MEDIA_CSP);
  headers.set("x-content-type-options", "nosniff");
  if (stored && !INLINE_TYPE.test(type)) headers.set("content-disposition", "attachment");
  return headers;
}

/**
 * Re-applies the rules to a response from the edge cache: entries cached before they existed are
 * kept for a year.
 * @param {Response} response
 */
function secured(response) {
  const stored = response.status === 200 || response.status === 206;
  const headers = withContentSecurity(new Headers(response.headers), stored);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

/** @param {string} key */
function missingVariant(key) {
  const source = sourceOfVariant(key);
  if (!source) return null;
  return new Response(null, {
    status: 302,
    headers: withCommonHeaders(new Headers({ location: source.href, "cache-control": VARIANT_PENDING })),
  });
}

function notFound() {
  return new Response("Not found", {
    status: 404,
    headers: withCommonHeaders(new Headers({ "cache-control": NOT_FOUND, "content-type": "text/plain" })),
  });
}

const worker = {
  /**
   * @param {Request} request
   * @param {{ MEDIA_BUCKET: any }} env
   * @param {{ waitUntil(promise: Promise<unknown>): void }} ctx
   */
  async fetch(request, env, ctx) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
    }
    const url = new URL(request.url);
    const key = objectKey(url.pathname);
    if (!key) return notFound();

    // The cache key ignores the query string: objects never change, so `?v=` adds nothing.
    const cacheKey = new Request(`${url.origin}/${key}`, { method: "GET" });
    const cache = caches.default;
    const ranged = request.headers.has("range");

    // cache.match answers Range and conditional requests from the cached full object.
    const cached = await cache.match(new Request(cacheKey, { headers: request.headers }));
    if (cached) return request.method === "HEAD" ? new Response(null, secured(cached)) : secured(cached);

    const object = await env.MEDIA_BUCKET.get(key, ranged ? { range: request.headers } : undefined);
    if (!object) {
      const response = missingVariant(key) ?? notFound();
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
      return response;
    }

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    withCommonHeaders(headers, true);
    headers.set("etag", object.httpEtag);
    headers.set("cache-control", IMMUTABLE);
    headers.set("accept-ranges", "bytes");

    if (ranged && object.range) {
      const { offset = 0, length = object.size - offset } = object.range;
      headers.set("content-range", `bytes ${offset}-${offset + length - 1}/${object.size}`);
      headers.set("content-length", String(length));
      return new Response(request.method === "HEAD" ? null : object.body, { status: 206, headers });
    }

    headers.set("content-length", String(object.size));
    const response = new Response(object.body, { status: 200, headers });
    ctx.waitUntil(cache.put(cacheKey, response.clone()));
    return request.method === "HEAD" ? new Response(null, response) : response;
  },
};

export default worker;
