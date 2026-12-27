import { timingSafeEqual } from "node:crypto";

import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";

import { LANDING_CACHE_TAG } from "@/features/landing/api/get-landing-data";
import { CATALOG_CACHE_TAG } from "@/lib/api/server-cache";

function isAuthorized(provided: string | null): boolean {
  const expected = process.env.REVALIDATE_SECRET;
  if (!expected || !provided) {
    return false;
  }
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Every shared tag. Each cached server read also carries `catalog` (see cachedRead), so these cover all data. */
const SITE_TAGS = [
  CATALOG_CACHE_TAG,
  LANDING_CACHE_TAG,
  "announcements",
  "live-trainings",
  "experts",
  "blog",
  "sitemap",
  "subscriptions",
  "b2b",
  "search",
  "catalog-index",
] as const;

/**
 * On-demand refresh (called by the backend after every admin write that changes the storefront).
 * Without `tag` it expires the whole site at once: every page (`revalidatePath("/", "layout")`) and
 * every cached API read (all tags), with `expire: 0` so no visitor is served the old copy and no page
 * is re-rendered from a mix of old and new data. `?tag=course-4` (or `package-1`, `consultation-2`, `expert-9`, `bundle-{slug}`,
 * `subscriptions` for the plans (/subscriptions, plan pages, /business/b2b), `b2b` for the B2B showcase, `search`
 * and `catalog-index` for listings, `announcements` for the bar above the header, `live-trainings` for the `/live` pages, `experts` for the `/experts` directory, `blog` for the
 * blog index, `blog-post-{slug}` for one post)
 * refreshes one product page only.
 * `curl -X POST -H "x-revalidate-secret: $REVALIDATE_SECRET" https://…/api/revalidate`
 */
export async function POST(request: NextRequest) {
  if (!isAuthorized(request.headers.get("x-revalidate-secret"))) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const tag = request.nextUrl.searchParams.get("tag");
  const single =
    tag &&
    /^(?:catalog|landing|announcements|auto-coupons|live-trainings|experts|blog|sitemap|subscriptions|b2b|search|catalog-index|(?:course|diploma|package|consultation|expert|bundle)-[a-z0-9-]{1,200}|blog-post-[a-z0-9-]{1,200})$/.test(tag)
      ? tag
      : null;
  // Expire at once (no stale copy is ever served) so the very next visit shows the edit.
  if (single) {
    revalidateTag(single, { expire: 0 });
    return NextResponse.json({ ok: true, revalidated: [single] });
  }
  for (const item of SITE_TAGS) revalidateTag(item, { expire: 0 });
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, revalidated: [...SITE_TAGS, "/ (layout)"] });
}
