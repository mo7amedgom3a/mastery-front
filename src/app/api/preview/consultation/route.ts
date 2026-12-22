import { NextResponse } from "next/server";

import { getConsultationDetail } from "@/features/consultation-detail/api/get-consultation-detail";
import {
  PREVIEW_NO_STORE,
  previewFailed,
  previewNotFound,
  previewTokenOf,
} from "@/features/preview/require-preview-token";

export const dynamic = "force-dynamic";

/**
 * The consultation page data for the admin Studio's live preview; the unsaved page is overlaid in the browser.
 * Only for a `/preview/*` page holding the admin's preview token (`x-preview-token`, SEC-15/SEC-53).
 */
export async function GET(request: Request) {
  if (!previewTokenOf(request)) return previewNotFound();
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
