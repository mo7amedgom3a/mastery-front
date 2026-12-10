import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BlogStudio } from "@/features/expert-studio/loaders";

export const metadata: Metadata = { title: "تعديل مقال" };

export default async function Page({ params }: PageProps<"/expert/studio/blog/[postId]">) {
  const { postId } = await params;
  if (!/^[0-9a-fA-F-]{36}$/.test(postId)) notFound();
  return <BlogStudio postId={postId} />;
}
