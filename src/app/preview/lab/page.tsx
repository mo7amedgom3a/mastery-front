import type { Metadata } from "next";

import { requirePreviewToken } from "@/features/preview/require-preview-token";

import { LabPreviewPage } from "./preview-client";

// Per request and never stored: every preview carries its own short-lived token (SEC-15).
export const dynamic = "force-dynamic";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** The admin's live lab preview. The admin opens it with a short-lived `?token=`; anyone else gets a 404. */
export default async function Page({ searchParams }: PageProps<"/preview/lab">) {
  await requirePreviewToken(searchParams);
  return <LabPreviewPage />;
}
