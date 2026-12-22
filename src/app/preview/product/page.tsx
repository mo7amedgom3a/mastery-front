import type { Metadata } from "next";

import { requirePreviewAccess } from "@/features/preview/require-preview-token";

import { ProductPreviewPage } from "./preview-client";

// Per request and never stored: every preview carries its own short-lived token (SEC-15).
export const dynamic = "force-dynamic";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * The admin's live product preview. Opened by the admin (short-lived `?token=`)
 * or framed by the expert studio (signed in); anyone else gets a 404. It reads product data through
 * `/api/preview/*` with the same access.
 */
export default async function Page({ searchParams }: PageProps<"/preview/product">) {
  await requirePreviewAccess(searchParams);
  return <ProductPreviewPage />;
}
