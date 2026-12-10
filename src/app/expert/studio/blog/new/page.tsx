import type { Metadata } from "next";

import { BlogStudio } from "@/features/expert-studio/loaders";

export const metadata: Metadata = { title: "مقال جديد" };

export default async function Page({ searchParams }: PageProps<"/expert/studio/blog/new">) {
  const { draft } = await searchParams;
  const draftId = typeof draft === "string" && /^[0-9a-fA-F-]{36}$/.test(draft) ? draft : undefined;
  return <BlogStudio draftId={draftId} />;
}
