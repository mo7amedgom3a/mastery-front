"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import type { AdPixel } from "@/lib/ad-pixels/config";
import { configureAdPixels, sendAdEvent } from "@/lib/ad-pixels/events";
import { productFromUrl } from "@/lib/observability/route-pattern";

/** Signed-in areas, one-time links and previews: what someone does there is not the ad platforms' business. */
const PRIVATE = /^\/(?:students|expert|marketer|preview|egress|emails|planner|blog\/unsubscribe|verify)(?:\/|$)/;
/** Offers whose page is keyed by their catalog slug; the rest carry it as `course-4`. */
const BY_SLUG = /^\/(?:live|bundles|subscriptions)\/([^/]+)$/;

function contentId(pathname: string): string | undefined {
  const product = productFromUrl(pathname);
  if (product) return `${product.kind}-${product.id}`;
  const slug = BY_SLUG.exec(pathname)?.[1];
  return slug && decodeURIComponent(slug);
}

/** Reports page views and product views to the ad pixels. Mounted once, in the root layout. */
export function AdPixels({ pixels }: { pixels: AdPixel[] }) {
  const pathname = usePathname();
  const reported = useRef<string | null>(null);

  useEffect(() => configureAdPixels(pixels), [pixels]);

  useEffect(() => {
    // Once per page, also when React runs the effect again.
    if (reported.current === pathname) return;
    reported.current = pathname;
    if (PRIVATE.test(pathname)) return;
    sendAdEvent({ name: "page_view" });
    const id = contentId(pathname);
    if (id) sendAdEvent({ name: "view_content", id });
  }, [pathname]);

  return null;
}
