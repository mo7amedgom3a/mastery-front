/**
 * The admin API types the ported studio files use, and their upload calls, backed by the expert's own
 * image upload (`/api/expert/uploads`). Kept in the admin's shapes so the editors stay as in the admin.
 */
import { uploadExpertImage } from "@/lib/api/expert-workspace";

export type BlogCoverImage = { url: string; alt: string };

/** A BlockNote block (props are scalars; list props are JSON strings on the custom blocks). */
export type BlogBlock = {
  id?: string;
  type: string;
  props?: Record<string, string | number | boolean | null>;
  content?: unknown;
  children?: BlogBlock[];
};

export type BlogDocumentMeta = { title: string; summary: string; cover: BlogCoverImage | null; tags: string[] };

export type BlogDocument = { schema_version: number; meta: BlogDocumentMeta; blocks: BlogBlock[] };

/** The fields of a post `documentOfPost` reads. */
export type BlogPostDetail = {
  title: string;
  summary: string;
  cover_image_url: string | null;
  cover_image_alt: string | null;
  tags: string[];
  document: Partial<BlogDocument>;
};

export type BlogAsset = { url: string; alt_text: string | null };

export type ContentImage = { asset_id?: string | null; url: string; alt: string };
export type ContentBanner = ContentImage & { headline: string };
export type ContentInstructor = { ref: string; display_name: string; avatar_url?: string | null };

export type StudioMeta = {
  title: string;
  summary: string;
  cover?: ContentImage | null;
  banner?: ContentBanner | null;
  intro_video_id?: string | null;
  instructors?: ContentInstructor[];
};

export type StudioDocument = { schema_version: number; meta?: StudioMeta; blocks?: { [key: string]: unknown }[] };

export type StudioAsset = { url: string; alt_text: string | null };

export async function uploadBlogAsset(_postId: string, file: File): Promise<{ url: string }> {
  return { url: await uploadExpertImage(file) };
}

export async function uploadStudioAsset(_productRef: string, file: File): Promise<{ url: string }> {
  return { url: await uploadExpertImage(file) };
}
