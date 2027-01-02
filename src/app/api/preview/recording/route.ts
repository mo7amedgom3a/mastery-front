import { NextResponse, type NextRequest } from "next/server";

import { PREVIEW_NO_STORE, previewAccessOf, previewFailed, previewNotFound, previewOrFreshRead } from "@/features/preview/require-preview-token";
import { verifyIntroVideo } from "@/features/product-detail/api/intro-video";
import { introVideoSource } from "@/features/product-detail/model/mappers-b2c";
import type { CatalogProductResponse } from "@/lib/api/catalog";
import { getProductContent } from "@/lib/api/product-content";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const dynamic = "force-dynamic";

/**
 * What the recording's page needs besides the data the admin posts (`RecordingPreview`): its published Studio page,
 * if it has one, and its intro video once checked. Same access as the other `/api/preview/*` routes.
 */
export async function GET(request: NextRequest) {
  const access = previewAccessOf(request);
  if (!access) return previewNotFound();
  const params = new URL(request.url).searchParams;
  const productId = params.get("product") ?? "";
  if (!UUID.test(productId)) {
    return NextResponse.json({ error: "bad product id" }, { status: 400, headers: PREVIEW_NO_STORE });
  }
  try {
    const content = await getProductContent(productId, previewOrFreshRead(access, [productId])).catch(() => null);
    const own = { product: { title: params.get("title") }, intro_video_id: params.get("video") } as CatalogProductResponse;
    const introVideo = await verifyIntroVideo(introVideoSource(own, content), true);
    return NextResponse.json({ content, introVideo }, { headers: PREVIEW_NO_STORE });
  } catch (error) {
    return previewFailed("preview_recording_failed", error);
  }
}
