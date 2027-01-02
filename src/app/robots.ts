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
 * Search pages that are never indexed (`isIndexableState`): keyword searches and every filter finer
 * than a tab or one category. Their combinations are endless, so crawlers are kept out altogether.
 */
const SEARCH_FILTER_PATHS = [
  "q",
  "skill",
  "tag",
  "trainer",
  "cohort",
  "expert",
  "free",
  "price_min",
  "price_max",
  "hours_min",
  "hours_max",
  "sort",
  "mode",
  "correction",
].flatMap((name) => [`/search?${name}=`, `/search?*&${name}=`]);

const DISALLOWED = [...PRIVATE_PATHS, ...SEARCH_FILTER_PATHS, "/search?*category=*category="];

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
      { userAgent: "*", allow: "/", disallow: DISALLOWED },
      { userAgent: AI_CRAWLERS, allow: "/", disallow: DISALLOWED },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
