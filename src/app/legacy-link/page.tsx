import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { resolveLegacyUrl } from "@/lib/api/legacy-urls";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { robots: { index: false, follow: true } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Where a path no page answers lands (next.config `rewrites().fallback`), with the path in `from` and
 * the visitor's own query kept. An old-site link staff mapped to a product in the admin redirects to
 * its page; anything else is the site's usual 404.
 */
export default async function LegacyLinkPage({ searchParams }: Props) {
  const params = await searchParams;
  const from = typeof params.from === "string" ? params.from : "";
  if (!from.startsWith("/") || from.startsWith("//")) notFound();
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key === "from" || value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) query.append(key, item);
  }
  const href = await resolveLegacyUrl(query.size > 0 ? `${from}?${query}` : from);
  if (href) permanentRedirect(href);
  notFound();
}
