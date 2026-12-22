import "server-only";

import { cache } from "react";

import { ApiError, apiFetch } from "@/lib/api/client";
import { cachedRead } from "@/lib/api/server-cache";
import { previewRead } from "@/features/preview/require-preview-token";

import type { BlogPostDetail } from "../model/types";
import { BLOG_REVALIDATE_SECONDS } from "./get-blog-posts";

/** A published post with its document and related posts; null when there is no such post. */
export const getBlogPost = cache(async (slug: string): Promise<BlogPostDetail | null> => {
  try {
    return await apiFetch<BlogPostDetail>("/blog/posts/{slug}", {
      path: { slug },
      ...cachedRead(BLOG_REVALIDATE_SECONDS, ["blog", `blog-post-${slug}`]),
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
});

/**
 * The draft being edited in the Blog Studio, including unpublished posts. The admin's short-lived
 * preview token is passed on as `x-preview-token` and checked by the backend (SEC-15). Uncached so
 * a save shows on the next reload.
 */
export const getBlogPostPreview = cache(async (slug: string, token: string): Promise<BlogPostDetail | null> => {
  try {
    return await apiFetch<BlogPostDetail>("/blog/posts/{slug}/preview", {
      path: { slug },
      ...previewRead(token),
    });
  } catch (error) {
    // A refused or expired token reads as "no such draft".
    if (error instanceof ApiError && [401, 403, 404].includes(error.status)) return null;
    throw error;
  }
});
