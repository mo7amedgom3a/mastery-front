import { redirect } from "next/navigation";

import { routes } from "@/config/routes";

export default async function Page({ searchParams }: PageProps<"/expert/blog/new">) {
  const { draft } = await searchParams;
  const draftId = typeof draft === "string" && /^[0-9a-fA-F-]{36}$/.test(draft) ? draft : undefined;
  redirect(draftId ? `${routes.expertStudioBlogNew}?draft=${draftId}` : routes.expertStudioBlogNew);
}
