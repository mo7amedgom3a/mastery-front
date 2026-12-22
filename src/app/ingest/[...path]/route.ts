import { proxyIngest } from "@/lib/observability/ingest-proxy";

// Always per request: a proxy, never a cached page.
export const dynamic = "force-dynamic";

/** Same-origin PostHog proxy; see `proxyIngest` for what is (and is never) forwarded. */
export function GET(request: Request) {
  return proxyIngest(request);
}

export function POST(request: Request) {
  return proxyIngest(request);
}
