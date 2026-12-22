/**
 * The same-origin PostHog proxy behind `/ingest/*` (SEC-16/SEC-74). It replaced a next.config
 * rewrite that passed every request header on to PostHog, the visitor's cookies included (session,
 * expert and LMS tokens). Only the paths the SDK uses are allowed, and only the method, body,
 * content type, user agent, query string and the visitor's IP (for PostHog's geo lookup) are sent.
 * Nothing from PostHog's response but its body, status and content/cache type comes back: no cookies.
 */

type Upstream = "api" | "assets";

/** The paths posthog-js (1.43x) calls under `api_host`, and which PostHog host serves each. */
const ALLOWED: Array<{ pattern: RegExp; upstream: Upstream; methods: readonly string[] }> = [
  // Events, batched events, session replay snapshots.
  { pattern: /^\/(?:e|batch|s|i\/v0\/e)\/?$/, upstream: "api", methods: ["POST"] },
  // Feature flags / remote settings (`/flags/?v=2`; `/decide/` on older SDKs).
  { pattern: /^\/(?:flags|decide)\/?$/, upstream: "api", methods: ["GET", "POST"] },
  { pattern: /^\/api\/surveys\/?$/, upstream: "api", methods: ["GET"] },
  // Lazy-loaded SDK bundles (`/static/<name>.js`) and the project's remote config (`/array/<token>/config(.js)`).
  { pattern: /^\/static\/[A-Za-z0-9._/-]+\.js$/, upstream: "assets", methods: ["GET"] },
  { pattern: /^\/array\/[A-Za-z0-9_-]+\/config(?:\.js)?$/, upstream: "assets", methods: ["GET"] },
];

/** Request headers PostHog gets; everything else (cookie, authorization, …) is dropped. */
const FORWARD_REQUEST_HEADERS = ["content-type", "user-agent"] as const;
/** Response headers the browser gets; never set-cookie. */
const FORWARD_RESPONSE_HEADERS = ["content-type", "cache-control"] as const;
/** Replay chunks are the largest payloads; anything bigger is not from the SDK. */
const MAX_BODY_BYTES = 16 * 1024 * 1024;

export type IngestHosts = { api: string; assets: string };

export function posthogHosts(apiHost = process.env.NEXT_PUBLIC_POSTHOG_HOST): IngestHosts {
  const api = (apiHost?.trim() || "https://us.i.posthog.com").replace(/\/$/, "");
  return { api, assets: api.replace(".i.posthog.com", "-assets.i.posthog.com") };
}

/** The upstream URL for an `/ingest/...` request, or null when the path or method is not one the SDK uses. */
export function ingestTarget(url: URL, method: string, hosts: IngestHosts): string | null {
  if (!url.pathname.startsWith("/ingest/")) return null;
  const path = url.pathname.slice("/ingest".length);
  if (path.includes("..") || path.includes("//")) return null;
  const rule = ALLOWED.find((entry) => entry.pattern.test(path));
  if (!rule || !rule.methods.includes(method)) return null;
  return `${hosts[rule.upstream]}${path}${url.search}`;
}

export async function proxyIngest(
  request: Request,
  hosts: IngestHosts = posthogHosts(),
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const method = request.method.toUpperCase();
  const target = ingestTarget(new URL(request.url), method, hosts);
  if (!target) return new Response(null, { status: 404 });

  const headers = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // PostHog geolocates by IP; Cloudflare puts the visitor's in cf-connecting-ip.
  const clientIp = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-real-ip");
  if (clientIp) headers.set("x-forwarded-for", clientIp);

  let body: ArrayBuffer | undefined;
  if (method === "POST") {
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return new Response(null, { status: 413 });
    body = await request.arrayBuffer();
    if (body.byteLength > MAX_BODY_BYTES) return new Response(null, { status: 413 });
  }

  let upstream: Response;
  try {
    upstream = await fetchImpl(target, { method, headers, body, redirect: "manual", credentials: "omit", cache: "no-store" });
  } catch {
    return new Response(null, { status: 502 });
  }
  const responseHeaders = new Headers();
  for (const name of FORWARD_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  if (!responseHeaders.has("cache-control")) responseHeaders.set("cache-control", "no-store");
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}
