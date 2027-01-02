import { NextResponse, type NextRequest } from "next/server";

import { emptySearchState, searchHref } from "@/features/search/model/params";
import { getSearchOptions } from "@/lib/api/search";
import { cachedRead } from "@/lib/api/server-cache";

const read = cachedRead(3600, ["sitemap"]);

/**
 * The old site's category pages by name, `/browse/category/المالية والمحاسبة` (numeric ids redirect in
 * next.config). Opens the category of that name, or the courses listing when there is none.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/browse/category/[name]">) {
  const { name } = await params;
  let category: string | undefined;
  try {
    const wanted = decodeURIComponent(name).trim();
    const { categories } = await getSearchOptions({ limit: 500 }, read);
    category = categories.find((item) => item.name?.trim() === wanted)?.code.toLowerCase();
  } catch (error) {
    // Temporary, so the right category is found once the API answers again.
    console.error("[api] old category link lookup failed", error);
    return NextResponse.redirect(new URL(searchHref(emptySearchState), request.url), 307);
  }
  const href = searchHref({ ...emptySearchState, categories: category ? [category] : [] });
  return NextResponse.redirect(new URL(href, request.url), 308);
}
