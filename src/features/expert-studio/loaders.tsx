"use client";

import dynamic from "next/dynamic";

import { Skeleton } from "@/components/ui/skeleton";

/**
 * The studios load BlockNote and Mantine; they are client-only and split out here, so the editor never reaches
 * the server bundle or any public page.
 */
function Loading() {
  return (
    <div className="flex flex-col gap-4 p-6" aria-busy="true">
      <Skeleton className="h-14" />
      <Skeleton className="h-[70dvh]" />
    </div>
  );
}

export const BlogStudio = dynamic(() => import("./blog-studio").then((m) => m.BlogStudio), { ssr: false, loading: Loading });
export const ProfileStudio = dynamic(() => import("./profile-studio").then((m) => m.ProfileStudio), { ssr: false, loading: Loading });
export const ConsultationStudio = dynamic(() => import("./consultation-studio").then((m) => m.ConsultationStudio), {
  ssr: false,
  loading: Loading,
});
