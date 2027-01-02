import { NextResponse, type NextRequest } from "next/server";

import { resolveLegacyUrl } from "@/lib/api/legacy-urls";

/** Links copied out of HTML or with a stray ending still name their course: `&amp;id=19`, `id=21/`. */
function legacyParams(raw: URLSearchParams): URLSearchParams {
  const params = new URLSearchParams();
  raw.forEach((value, key) => {
    const name = key.replace(/^amp;/, "");
    params.append(name, name === "id" ? (value.match(/^\d+/)?.[0] ?? value) : value);
  });
  return params;
}

/**
 * The old site's course page, `/courses/course?coursetitle=MLTD&id=398`: links customers still hold (and
 * www.emasteryacademy.com redirects here with the query kept). The page it opens now is set per product in
 * the admin («الروابط القديمة»), or is the product built from the old LMS id. An unknown link searches for
 * its title rather than showing a 404.
 */
export async function GET(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const searchParams = legacyParams(request.nextUrl.searchParams);
  const href = await resolveLegacyUrl(`${pathname}?${searchParams}`);
  if (href) return NextResponse.redirect(new URL(href, request.url), 308);
  const title = searchParams.get("coursetitle")?.replaceAll("_", " ").trim();
  const fallback = title ? `/search?q=${encodeURIComponent(title.slice(0, 120))}` : "/search";
  return NextResponse.redirect(new URL(fallback, request.url), 307);
}
