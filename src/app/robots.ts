import type { MetadataRoute } from "next";

import { getSiteUrl, isIndexable } from "@/config/env";

// Per-visitor pages (also noindexed in their metadata) have nothing for a crawler.
// Rules match by prefix, so a bare "/expert" would also block the public /experts and /marketers
// pages: the dashboard roots are anchored with `$` (end of URL, honoured by Google and Bing).
const PRIVATE_PATHS = [
  "/api/",
  "/students/",
  "/expert$",
  "/expert/",
  "/marketer$",
  "/marketer/",
  "/preview/",
  "/egress/",
  "/gift$",
  "/gift?",
  "/planner$",
  "/planner/",
  "/cart",
  "/wishlist",
  "/checkout/",
  "/login",
  "/register",
  "/ingest/",
  "/blog/unsubscribe",
];

/**
 * AI crawlers are allowed on purpose (business decision: maximum visibility in AI answers and
 * assistants, including training crawlers). Listed explicitly so the policy is visible and easy to
 * change per bot. A bot that matches a named group ignores `*`, hence the repeated disallows.
 */
const AI_CRAWLERS = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "GPTBot",
  "PerplexityBot",
  "Perplexity-User",
  "Claude-SearchBot",
  "Claude-User",
  "ClaudeBot",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
];

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  // Staging / previews: keep everything out of search indexes.
  if (!isIndexable()) {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }

  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
      { userAgent: AI_CRAWLERS, allow: "/", disallow: PRIVATE_PATHS },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
