import { notFound, redirect } from "next/navigation";

import { routes } from "@/config/routes";

export default async function Page({ params }: PageProps<"/expert/blog/[postId]">) {
  const { postId } = await params;
  if (!/^[0-9a-fA-F-]{36}$/.test(postId)) notFound();
  redirect(routes.expertStudioBlog(postId));
}
