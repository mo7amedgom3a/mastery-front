import { NextResponse, type NextRequest } from "next/server";

import { resolveLegacyUrl } from "@/lib/api/legacy-urls";

/**
 * The old site's course page, `/courses/course?coursetitle=MLTD&id=398`: links customers still hold (and
 * www.emasteryacademy.com redirects here with the query kept). The page it opens now is set per product in
 * the admin («الروابط القديمة»), or is the product built from the old LMS id. An unknown link searches for
 * its title rather than showing a 404.
 */
export async function GET(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;
  const href = await resolveLegacyUrl(`${pathname}${search}`);
  if (href) return NextResponse.redirect(new URL(href, request.url), 308);
  const title = searchParams.get("coursetitle")?.trim();
  const fallback = title ? `/search?q=${encodeURIComponent(title.slice(0, 120))}` : "/search";
  return NextResponse.redirect(new URL(fallback, request.url), 307);
}
