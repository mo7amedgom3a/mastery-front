import type { Metadata } from "next";

import { requirePreviewAccess } from "@/features/preview/require-preview-token";

import { AnnouncementBarPreviewPage } from "./preview-client";

// Per request and never stored: every preview carries its own short-lived token (SEC-15).
export const dynamic = "force-dynamic";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * The admin's live announcement bar preview. Opened by the admin (short-lived `?token=`)
 * or framed by the expert studio (signed in); anyone else gets a 404. It renders only what the framing
 * page posts.
 */
export default async function Page({ searchParams }: PageProps<"/preview/announcement-bar">) {
  await requirePreviewAccess(searchParams);
  return <AnnouncementBarPreviewPage />;
}
