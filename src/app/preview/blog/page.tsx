import type { Metadata } from "next";

import { BlogPostPage } from "@/features/blog/blog-post-page";
import { loadBlogPreviewPage } from "@/features/blog/api/load-blog-page";
import { BlogPreviewReceiver } from "@/features/blog/components/blog-preview-receiver";
import { requirePreviewAccess } from "@/features/preview/require-preview-token";

// Per request and never stored: every preview carries its own short-lived token (SEC-15).
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "معاينة مقال",
  robots: { index: false, follow: false },
};

function slugOf(value: string | string[] | undefined): string {
  const slug = Array.isArray(value) ? value[0] : value;
  return slug?.trim() || "";
}

/**
 * The Blog Studio's preview. `?slug=` is the admin's open-in-tab mode, only with its short-lived
 * `?token=` (404 without one): the draft is fetched server-side with the token as
 * `x-preview-token` (the backend checks it) and rendered with no header/footer. No slug means the Studio frames this
 * page and drives it with `{source:"mastery-studio", type:"render", kind:"blog-post", base, document}`
 * messages; the receiver announces `ready` and renders each payload in the browser.
 */
export default async function BlogPreviewRoute({ searchParams }: PageProps<"/preview/blog">) {
  const params = await searchParams;
  const slug = slugOf(params.slug);
  if (!slug) {
    // Renders only what the framing studio posts: the admin, or the expert studio on this origin.
    await requirePreviewAccess(searchParams);
    return <BlogPreviewReceiver />;
  }
  // A draft read on the server: only with the admin's token.
  const { token } = (await requirePreviewAccess(searchParams, { tokenOnly: true })) as { token: string };
  const post = await loadBlogPreviewPage(slug, token);
  return <BlogPostPage post={post} preview />;
}
