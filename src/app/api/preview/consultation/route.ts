import { NextResponse, type NextRequest } from "next/server";

import { getConsultationDetail } from "@/features/consultation-detail/api/get-consultation-detail";
import {
  PREVIEW_NO_STORE,
  previewFailed,
  previewNotFound,
  previewAccessOf,
} from "@/features/preview/require-preview-token";

export const dynamic = "force-dynamic";

/**
 * The consultation page data for the admin Studio's live preview; the unsaved page is overlaid in the browser.
 * Only for a `/preview/*` page: the admin's preview token (`x-preview-token`) or a signed-in visitor
 * (the expert studio); anyone else gets a 404 (SEC-15/SEC-53).
 */
export async function GET(request: NextRequest) {
  if (!previewAccessOf(request)) return previewNotFound();
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json({ error: "bad consultation id" }, { status: 400, headers: PREVIEW_NO_STORE });
  }
  try {
    const data = await getConsultationDetail(String(id));
    if (!data) return previewNotFound();
    return NextResponse.json({ data }, { headers: PREVIEW_NO_STORE });
  } catch (error) {
    return previewFailed("preview_consultation_failed", error);
  }
}
