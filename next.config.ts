import FaroSourceMapUploaderPlugin from "@grafana/faro-webpack-plugin";
import type { NextConfig } from "next";
import { adminOrigins } from "./src/config/admin-origins";
import { isIndexable } from "./src/config/env";
import { AD_PIXEL_SCRIPT_HOSTS } from "./src/lib/ad-pixels/config";

// Grafana Faro source-map upload. App/stack ids come from the Faro app (see .env.example); the API
// key is a build-time secret, so uploads are skipped (not failed) when it is absent.
const faroAppName = process.env.NEXT_PUBLIC_FARO_APP_NAME?.trim() || "mastery-app";
const faroUploadEndpoint =
  process.env.FARO_API_ENDPOINT?.trim() || "https://faro-api-prod-us-east-2.grafana.net/faro/api/v1";
const faroAppId = process.env.FARO_APP_ID?.trim() || "2376";
const faroStackId = process.env.FARO_STACK_ID?.trim() || "1934797";
const faroApiKey = process.env.FARO_API_KEY?.trim();


// Buckets the legacy backend serves product imagery from, plus the site's own upload host.
// `b2blogos` holds the B2B trusted-company logos.
const s3Buckets = ["course", "curriculum", "consultant", "category", "instructor", "trainer", "b2blogos"].map(
  (bucket) => ({
    protocol: "https" as const,
    hostname: "s3.eu-west-1.amazonaws.com",
    pathname: `/${bucket}.emasteryacademy.com/**`,
  }),
);
// Course Studio images on the new backend's bucket, served by public URL under catalog/assets/.
// The prod bucket is the default; the dev bucket stays allowed while older rows still point at it.
// Override with NEXT_ASSETS_S3_HOSTNAMES (comma-separated) for another environment.
const assetBucketHostnames = (
  process.env.NEXT_ASSETS_S3_HOSTNAMES?.trim() ||
  "mastery-b2c-prod-app-844339186365.s3.us-east-1.amazonaws.com,mastery-bucket-1234.s3.us-east-1.amazonaws.com"
)
  .split(",")
  .map((hostname) => hostname.trim())
  .filter(Boolean)
  .map((hostname) => ({ protocol: "https" as const, hostname, pathname: "/catalog/assets/**" }));
// Bunny Stream thumbnails for promo-video posters (the library's CDN host, see .env.example).
const bunnyCdnHostname = process.env.BUNNY_CDN_HOSTNAME?.trim();

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  // Consultation rooms and labs need the camera/microphone; nothing needs geolocation.
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=(self)",
  },
];

// Where scripts may come from (SEC-52). A per-request nonce would make every ISR page dynamic
// (Next inlines its RSC bootstrap and needs a fresh nonce per response; OpenNext then cannot serve
// the page from its cache), so this is a host allow-list with 'unsafe-inline' for Next's own inline
// scripts (RSC payload, theme and announcement-bar scripts). It still stops scripts from any other
// host. Inline XSS is mitigated at the rendering boundary (React escaping, JSON-LD escaping,
// sandboxed author frames) and tested (scripts/test-security.ts).
//   'self'                        Next chunks, PostHog's lazy bundles (/ingest/static), /cdn-cgi
//   'wasm-unsafe-eval'            Excalidraw's font subsetting (consultation whiteboard)
//   cdn(-sandbox).tamara.co       Tamara's widget-v2 (cart/checkout, tamara-widget.tsx)
//   static.cloudflareinsights.com Cloudflare Web Analytics beacon, injected at the edge when enabled
//   AD_PIXEL_SCRIPT_HOSTS         the ad platforms' pixels (src/lib/ad-pixels)
// Faro, PostHog, LiveKit and the payment flows are bundled npm code or redirects: nothing else loads
// a script. Dev also needs 'unsafe-eval' (React's dev tooling and Fast Refresh).
const scriptSrc = [
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "https://cdn.tamara.co https://cdn-sandbox.tamara.co https://static.cloudflareinsights.com",
  ...AD_PIXEL_SCRIPT_HOSTS,
  ...(process.env.NODE_ENV === "development" ? ["'unsafe-eval'"] : []),
].join(" ");
// Workers fall back to script-src; Excalidraw and LiveKit start theirs from blob: URLs.
const workerSrc = "worker-src 'self' blob:";
const scriptCsp = `${scriptSrc}; ${workerSrc}`;

// The enforced CSP: framing, plugins, base URL, form targets and script sources.
const baselineCsp =
  `frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; ${scriptCsp}`;
const baselineFraming = [
  { key: "Content-Security-Policy", value: baselineCsp },
  { key: "X-Frame-Options", value: "DENY" },
];

/** Old-site paths (www.emasteryacademy.com) → the pages that replace them. Permanent (301/308). */
const legacySiteRedirects = [
  { source: "/course/:id(\\d+)/:rest*", destination: "/courses/:id", permanent: true },
  { source: "/diploma/:id(\\d+)/:rest*", destination: "/diplomas/:id", permanent: true },
  { source: "/package/:id(\\d+)/:rest*", destination: "/packages/:id", permanent: true },
  { source: "/browse/category/0", destination: "/search?type=course", permanent: true },
  { source: "/browse/category/:id(\\d+)", destination: "/search?type=course&category=legacy-category-:id", permanent: true },
  { source: "/browse/diploma/:id*", destination: "/search?type=diploma", permanent: true },
  // Packages are not listed (src/config/catalog.ts); temporary, like /packages below.
  { source: "/browse/packages/:id*", destination: "/search?type=course", permanent: false },
  // /browse/category/{Arabic name} is src/app/browse/category/[name]/route.ts.
  { source: "/advice", destination: "/search?type=consultation", permanent: true },
  { source: "/advice/category/:name", destination: "/search?type=consultation", permanent: true },
  // The site before that one: /ar/course/main/{name}. Its names match no product of today.
  { source: "/ar/course/main/:name", destination: "/search?type=course", permanent: true },
  // Old posts by number; today's posts have word slugs.
  { source: "/blog/:id(\\d+)", destination: "/blog", permanent: true },
  { source: "/about-us", destination: "/#about", permanent: true },
  { source: "/check-certificate", destination: "/verify", permanent: true },
  { source: "/companies-requests", destination: "/business/request", permanent: true },
  { source: "/contact-with-us", destination: "/customer-support", permanent: true },
  { source: "/join-us", destination: "/trainers", permanent: true },
  { source: "/marketing", destination: "/marketers", permanent: true },
  { source: "/privacy-policy", destination: "/privacy", permanent: true },
  { source: "/terms-of-use", destination: "/terms", permanent: true },
  { source: "/shopping-basket", destination: "/cart", permanent: true },
  // /courses/course?coursetitle=…&id=… (the old course page) is src/app/courses/course/route.ts: staff map those links per product.
];

/**
 * The site lives on the apex domain (NEXT_PUBLIC_SITE_URL). www and the old landing host serve the
 * same app, so they redirect there permanently and Google keeps one copy of every page. /api is left
 * alone: server callbacks (revalidation, webhooks) may still POST to the old hosts.
 */
const CANONICAL_ORIGIN = "https://emasteryacademy.com";
const hostRedirects = ["www.emasteryacademy.com", "landing.emasteryacademy.com"].map((host) => ({
  source: "/:path((?!api(?:/|$)).*)",
  has: [{ type: "host" as const, value: host }],
  destination: `${CANONICAL_ORIGIN}/:path`,
  permanent: true,
}));

// One id per build, inlined into client and server code. Long-open tabs compare theirs with the
// live one (/api/version) and switch to full page loads after a deploy (src/lib/stale-build.ts).
// next.config is evaluated more than once per build (build workers too); the env var pins one value.
process.env.MA_BUILD_ID ||= `${process.env.GITHUB_SHA?.trim().slice(0, 12) || "local"}-${Date.now().toString(36)}`;
const buildId = process.env.MA_BUILD_ID;

const nextConfig: NextConfig = {
  output: "standalone",
  env: { NEXT_PUBLIC_BUILD_ID: buildId },
  reactStrictMode: true,
  // Dev only: LiveKit egress opens /egress/recorder through a cloudflared quick tunnel when a consultation
  // recording is tested locally. Without this the dev server refuses to hydrate pages from that host.
  allowedDevOrigins: ["*.trycloudflare.com"],
  typedRoutes: true,
  poweredByHeader: false,
  // Browser source maps exist only for the Faro webpack plugin's upload. Without the upload key
  // there is no reason to emit (and risk serving) them; the build check also removes any leftovers.
  productionBrowserSourceMaps: Boolean(faroApiKey),
  // PostHog's API paths end in a slash (`/e/`, `/flags/`), so the built-in slash-stripping redirect
  // is turned off and re-added below for every path except /ingest: page URLs keep one canonical form.
  skipTrailingSlashRedirect: true,
  // /ingest/* (PostHog) is a route handler, not a rewrite: a rewrite to an external host forwards
  // every request header, the visitor's cookies included (SEC-16). See src/lib/observability/ingest-proxy.ts.
  async redirects() {
    return [
      // First, so an old-host URL lands on the apex in one hop (later rules then run there).
      ...hostRedirects,
      { source: "/:path((?!ingest(?:/|$)).+)/", destination: "/:path", permanent: true },
      // Trainer profiles moved to the expert page; the trainer id is the expert key.
      { source: "/instructors/:id", destination: "/experts/:id", permanent: true },
      // One listing for every product type: the search page, filtered. Sources match the bare
      // path only, so detail pages (`/courses/{slug}`) are untouched; a query string on the old
      // URL is passed through (`/courses?category=20` keeps its category).
      // /subscriptions is individual plans only; company plans are on the B2B landing.
      {
        source: "/subscriptions",
        has: [{ type: "query", key: "audience", value: "company" }],
        destination: "/business/b2b#plans",
        permanent: false,
      },
      { source: "/courses", destination: "/search?type=course", permanent: true },
      { source: "/diplomas", destination: "/search?type=diploma", permanent: true },
      // Packages are not listed (src/config/catalog.ts); temporary, so they can come back.
      { source: "/packages", destination: "/search?type=course", permanent: false },
      { source: "/consultations", destination: "/search?type=consultation", permanent: true },
      // The old site (www.emasteryacademy.com, Angular): its URLs, mapped to the pages that replace
      // them, so links and Google's index carry over when that host points here. Product ids are the
      // same legacy ids on both sites.
      ...legacySiteRedirects,
      // Live labs API: the four deal-recovery labs are one lab with four sector scenarios.
      ...(process.env.NEXT_PUBLIC_LABS_API_MODE === "live"
        ? (["real-estate", "medical", "food", "restaurants"] as const).map((sector) => ({
            source: `/labs/deal-recovery-${sector}`,
            destination: `/labs/deal-recovery?scenario=${sector}`,
            permanent: false,
          }))
        : []),
    ];
  },
  // A path no page answers may be an old-site link staff mapped in the admin («الروابط القديمة»):
  // /legacy-link looks it up and redirects, or shows the usual 404. Fallback rewrites run only after
  // every page and dynamic route missed, so they never shadow a real page.
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [],
      fallback: [{ source: "/:path((?!api/|_next/|legacy-link)[^.]*)", destination: "/legacy-link?from=/:path" }],
    };
  },
  async headers() {
    const headers = isIndexable()
      ? securityHeaders
      : // Staging / previews: also covers non-HTML responses (images, llms.txt) that meta robots can't.
        [...securityHeaders, { key: "X-Robots-Tag", value: "noindex, nofollow" }];
    const previewAncestors = ["'self'", ...adminOrigins()];
    const previewCsp = [
      `frame-ancestors ${previewAncestors.join(" ")}`,
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      scriptCsp,
    ].join("; ");
    const previewFraming = [
      ...securityHeaders,
      // Preview is the one intentional framing surface; keep the admin allow-list exact.
      { key: "Content-Security-Policy", value: previewCsp },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
      // Each preview is per admin token: never kept by the browser, Cloudflare or OpenNext (SEC-15).
      { key: "Cache-Control", value: "private, no-store, max-age=0" },
    ];
    return [
      { source: "/:path*", headers },
      // Every page except /preview is unframeable. X-Frame-Options cannot express an allow-list,
      // so it is scoped to this non-preview pattern rather than set globally.
      { source: "/:path((?!preview(?:/|$)).*)", headers: baselineFraming },
      { source: "/preview/:path*", headers: previewFraming },
      { source: "/api/preview/:path*", headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }] },
    ];
  },
  images: {
    // Covers and portraits are resized ahead of time into R2 (scripts/image-variants.ts) and linked
    // directly from static.emasteryacademy.com by this loader: no `/_next/image`, so no Cloudflare
    // Images transformations (the free 5,000/month ran out and new covers broke, 2026-12).
    loader: "custom",
    loaderFile: "./src/lib/images/loader.ts",
    // 60 for decorative/background imagery (hero portrait grid), 75 is the default everywhere else.
    qualities: [60, 75],
    // The variant ladder (VARIANT_WIDTHS in src/lib/images/variants.ts) covers every size here.
    deviceSizes: [640, 828, 1080, 1280, 1920],
    imageSizes: [160, 256, 384],
    remotePatterns: [
      ...s3Buckets,
      ...assetBucketHostnames,
      // Public R2 media bucket (Course Studio, blog and lab images) behind the mastery-media Worker.
      { protocol: "https", hostname: "static.emasteryacademy.com", pathname: "/**" },
      { protocol: "https", hostname: "live.emasteryacademy.com", pathname: "/**" },
      { protocol: "https", hostname: "public.emasteryacademy.com", pathname: "/**" },
      // B2B success-story thumbnails (`img.youtube.com/vi/<id>/…`).
      { protocol: "https", hostname: "img.youtube.com", pathname: "/vi/**" },
      ...(bunnyCdnHostname ? [{ protocol: "https" as const, hostname: bunnyCdnHostname, pathname: "/**" }] : []),
    ],
  },

  // Only runs under `next build --webpack` (the build script): dev keeps Turbopack, whose plugin
  // API the Faro uploader does not implement. The plugin injects the bundle id into the client
  // bundles and uploads their source maps; with no API key it still injects and skips the upload.
  webpack(config, { dev, isServer }) {
    if (!dev && !isServer) {
      config.plugins.push(
        new FaroSourceMapUploaderPlugin({
          appName: faroAppName,
          endpoint: faroUploadEndpoint,
          appId: faroAppId,
          stackId: faroStackId,
          apiKey: faroApiKey ?? "",
          nextjs: true,
          recursive: true,
          gzipContents: true,
          verbose: true,
          skipUpload: !faroApiKey,
        }),
      );
    }
    return config;
  },
};

export default nextConfig;
