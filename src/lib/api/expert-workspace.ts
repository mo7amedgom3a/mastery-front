import { queryOptions } from "@tanstack/react-query";

import { customerRequest, withAuthCookies } from "@/lib/api/customers";
import { ApiError } from "@/lib/api/client";

export type ExpertProductType = "course" | "diploma" | "package" | "bundle" | "live_diploma" | "consultation";

/** A product the expert teaches or gives, with counts only (no learner details, no money). */
export type ExpertProduct = {
  product_id: string;
  slug: string;
  product_type: ExpertProductType | string;
  status: string;
  title: string | null;
  image: string | null;
  is_primary: boolean;
  via_consultant: boolean;
  learners: number;
  orders: number;
  rating: number | null;
  reviews: number;
};

export type ExpertPost = {
  post_id: string;
  slug: string;
  title: string;
  summary: string | null;
  cover_image_url: string | null;
  status: string;
  published_at: string | null;
  updated_at: string;
  reading_minutes: number | null;
  views_count: number;
  open_change_id: string | null;
  open_change_status: "draft" | "submitted" | null;
};

export type BlogCategoryOption = { category_id: string; slug: string; name: string };

export function listExpertProducts() {
  return customerRequest<ExpertProduct[]>("GET", "/api/v1/experts/me/products", withAuthCookies());
}

export function listExpertPosts() {
  return customerRequest<ExpertPost[]>("GET", "/api/v1/experts/me/posts", withAuthCookies());
}

export function listBlogCategoryOptions() {
  return customerRequest<BlogCategoryOption[]>("GET", "/api/v1/experts/me/blog-categories", withAuthCookies());
}

/** A consultation the expert gives, and the state of its detail page (edited in the studio). */
export type ConsultationPage = {
  product_id: string;
  slug: string;
  title: string | null;
  image: string | null;
  status: string;
  has_page: boolean;
  open_change_id: string | null;
  open_change_status: "draft" | "submitted" | null;
};

export function listConsultationPages() {
  return customerRequest<ConsultationPage[]>("GET", "/api/v1/experts/me/consultation-pages", withAuthCookies());
}

/** The consultation's README: what its page shows today when it has no studio page yet. */
export type ConsultationReadme = { markdown: string; source: string };

export function getConsultationReadme(productId: string) {
  return customerRequest<ConsultationReadme>(
    "GET",
    `/api/v1/experts/me/consultation-pages/${encodeURIComponent(productId)}/readme`,
    withAuthCookies(),
  );
}

/** My public page as it shows now (the fields the studio's «صفحتي» pre-fill reads). */
export type ExpertCurrentPage = {
  expert: { name: string; readme?: string | null };
  categories?: string[];
  skills?: { name: string }[];
  tags?: { name: string }[];
  highlights?: { what_i_do?: string[]; who_i_help?: string[] };
  consultations?: { slug: string }[];
  courses?: { slug: string }[];
  diplomas?: { slug: string }[];
  live_diplomas?: { slug: string }[];
  packages?: { slug: string }[];
  bundles?: { slug: string }[];
};

export function getExpertCurrentPage() {
  return customerRequest<ExpertCurrentPage>("GET", "/api/v1/experts/me/current-page", withAuthCookies());
}

export type ExpertAgentStatus = { enabled: boolean; turns_today: number; daily_turns: number };

export function getExpertAgentStatus() {
  return customerRequest<ExpertAgentStatus>("GET", "/api/v1/experts/me/agent/status", withAuthCookies());
}

/** Stores one image (PNG, JPEG or WebP, up to 5 MB) and answers its public URL. Browser only. */
export async function uploadExpertImage(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const response = await fetch("/api/expert/uploads", { method: "POST", body: form, credentials: "same-origin" });
  const body = (await response.json().catch(() => null)) as { url?: string; message?: string; detail?: string } | null;
  if (!response.ok || !body?.url) {
    throw new ApiError(response.status, body?.message ?? body?.detail ?? "تعذّر رفع الصورة.", { detail: body });
  }
  return body.url;
}

export const expertWorkspaceKeys = {
  all: ["expert-portal", "workspace"] as const,
  products: () => [...expertWorkspaceKeys.all, "products"] as const,
  posts: () => [...expertWorkspaceKeys.all, "posts"] as const,
  categories: () => [...expertWorkspaceKeys.all, "blog-categories"] as const,
  agentStatus: () => [...expertWorkspaceKeys.all, "agent-status"] as const,
  consultationPages: () => [...expertWorkspaceKeys.all, "consultation-pages"] as const,
  consultationReadme: (productId: string) => [...expertWorkspaceKeys.all, "consultation-readme", productId] as const,
  currentPage: () => [...expertWorkspaceKeys.all, "current-page"] as const,
};

export const expertWorkspaceQueries = {
  products: () => queryOptions({ queryKey: expertWorkspaceKeys.products(), queryFn: listExpertProducts }),
  posts: () => queryOptions({ queryKey: expertWorkspaceKeys.posts(), queryFn: listExpertPosts }),
  categories: () =>
    queryOptions({ queryKey: expertWorkspaceKeys.categories(), queryFn: listBlogCategoryOptions, staleTime: 10 * 60_000 }),
  agentStatus: () => queryOptions({ queryKey: expertWorkspaceKeys.agentStatus(), queryFn: getExpertAgentStatus }),
  consultationPages: () => queryOptions({ queryKey: expertWorkspaceKeys.consultationPages(), queryFn: listConsultationPages }),
  consultationReadme: (productId: string) =>
    queryOptions({
      queryKey: expertWorkspaceKeys.consultationReadme(productId),
      queryFn: () => getConsultationReadme(productId),
      staleTime: Infinity,
    }),
  currentPage: () => queryOptions({ queryKey: expertWorkspaceKeys.currentPage(), queryFn: getExpertCurrentPage, staleTime: Infinity }),
};
