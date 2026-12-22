import { NextResponse, type NextRequest } from "next/server";

import { getSiteUrl } from "@/config/env";
import { routes } from "@/config/routes";
import {
  PREVIEW_NO_STORE,
  previewFailed,
  previewNotFound,
  previewOrFreshRead,
  previewAccessOf,
} from "@/features/preview/require-preview-token";
import { toQrMatrix } from "@/features/product-detail/api/share-qr";
import { getCatalogProduct } from "@/lib/api/catalog";
import { ApiError } from "@/lib/api/client";

export const dynamic = "force-dynamic";

/**
 * The B2C package for the admin Studio's live preview, read fresh (uncached) so an edit shows at once.
 * It returns the raw product plus the share QR; the Studio's unsaved document and README are laid over it in
 * the browser (`PackagePreview`), so typing never waits on this request. Only for a `/preview/*` page: the
 * admin's preview token is passed on to the backend (drafts); a signed-in visitor (the expert studio) gets the
 * public package read fresh; anyone else a 404 (SEC-15/SEC-53).
 */
export async function GET(request: NextRequest) {
  const access = previewAccessOf(request);
  if (!access) return previewNotFound();
  const slug = new URL(request.url).searchParams.get("slug") ?? "";
  const match = slug.match(/(\d+)\s*$/);
  const id = match ? Number(match[1]) : Number.NaN;
  if (!Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json({ error: "bad package slug" }, { status: 400, headers: PREVIEW_NO_STORE });
  }
  try {
    const dto = await getCatalogProduct(slug, previewOrFreshRead(access, [`package-${id}`]));
    const shareUrl = `${getSiteUrl()}${routes.package(id)}`;
    const qr = toQrMatrix(`${shareUrl}?utm_source=qr&utm_medium=share`);
    return NextResponse.json({ dto, qr }, { headers: PREVIEW_NO_STORE });
  } catch (error) {
    if (error instanceof ApiError && [401, 403, 404].includes(error.status)) return previewNotFound();
    return previewFailed("preview_package_failed", error);
  }
}
