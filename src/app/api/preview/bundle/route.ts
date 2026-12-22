import { NextResponse, type NextRequest } from "next/server";

import { getBundleDetail } from "@/features/bundle-detail/api/get-bundle-detail";
import {
  PREVIEW_NO_STORE,
  previewFailed,
  previewNotFound,
  previewAccessOf,
} from "@/features/preview/require-preview-token";
import { toQrMatrix } from "@/features/product-detail/api/share-qr";
import { getSiteUrl } from "@/config/env";
import { routes } from "@/config/routes";

export const dynamic = "force-dynamic";

/**
 * Published bundle data for the Studio iframe; draft page edits are overlaid in the browser.
 * Only for a `/preview/*` page: the admin's preview token (`x-preview-token`) or a signed-in visitor
 * (the expert studio); anyone else gets a 404 (SEC-15/SEC-53).
 */
export async function GET(request: NextRequest) {
  if (!previewAccessOf(request)) return previewNotFound();
  const slug = new URL(request.url).searchParams.get("slug") ?? "";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 260) {
    return NextResponse.json({ error: "bad bundle slug" }, { status: 400, headers: PREVIEW_NO_STORE });
  }
  try {
    const bundle = await getBundleDetail(slug);
    const qr = toQrMatrix(`${getSiteUrl()}${routes.bundle(slug)}?utm_source=qr&utm_medium=share`);
    return NextResponse.json({ bundle, qr }, { headers: PREVIEW_NO_STORE });
  } catch (error) {
    return previewFailed("preview_bundle_failed", error);
  }
}
