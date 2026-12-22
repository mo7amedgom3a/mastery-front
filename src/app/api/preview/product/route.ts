import { NextResponse, type NextRequest } from "next/server";

import {
  PREVIEW_NO_STORE,
  previewFailed,
  previewNotFound,
  previewOrFreshRead,
  previewAccessOf,
} from "@/features/preview/require-preview-token";
import { verifyIntroVideo } from "@/features/product-detail/api/intro-video";
import { introVideoSource } from "@/features/product-detail/model/mappers-b2c";
import { getCatalogProduct } from "@/lib/api/catalog";
import { ApiError } from "@/lib/api/client";

const SLUG = /^(course|diploma)-(\d+)$/;

export const dynamic = "force-dynamic";

/**
 * The B2C course/diploma for the admin Studio's live preview, read fresh (uncached) so an edit shows at
 * once. The Studio overlays its unsaved document on it in the browser (`CoursePreview`). Only for a
 * `/preview/*` page: the admin's preview token is passed on to the backend (drafts); a signed-in visitor (the
 * expert studio) gets the public product read fresh; anyone else a 404 (SEC-15/SEC-53).
 */
export async function GET(request: NextRequest) {
  const access = previewAccessOf(request);
  if (!access) return previewNotFound();
  const params = new URL(request.url).searchParams;
  const slug = params.get("slug") ?? "";
  // The Studio's unsaved intro video id; empty keeps the product's own.
  const video = params.get("video")?.trim() || null;
  if (!SLUG.test(slug)) {
    return NextResponse.json({ error: "bad product slug" }, { status: 400, headers: PREVIEW_NO_STORE });
  }
  try {
    const dto = await getCatalogProduct(slug, previewOrFreshRead(access, [slug]));
    const source = introVideoSource({ ...dto, intro_video_id: video ?? dto.intro_video_id }, null);
    const introVideo = await verifyIntroVideo(source, true);
    return NextResponse.json({ dto, introVideo }, { headers: PREVIEW_NO_STORE });
  } catch (error) {
    if (error instanceof ApiError && [401, 403, 404].includes(error.status)) return previewNotFound();
    // Internal details go to the server log, never to the caller (SEC-62).
    return previewFailed("preview_product_failed", error);
  }
}
