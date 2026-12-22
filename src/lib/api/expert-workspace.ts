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

/** One of my products in numbers (counts only: no learner names or money). */
export type ExpertProductStats = {
  product_id: string;
  slug: string;
  title: string | null;
  product_type: string;
  status: string;
  image: string | null;
  learners: number;
  learners_all_time: number;
  orders: number;
  certificates: number;
  progress: { tracked: number; average: number | null; completed: number; in_progress: number; not_started: number; active_30d: number };
  monthly: { month: string; new_learners: number; orders: number }[];
  rating: number | null;
  reviews: number;
  rating_distribution: { stars: number; count: number }[];
  recent_reviews: { rating: number; comment: string; created_at: string }[];
};

export function getExpertProductStats(productId: string) {
  return customerRequest<ExpertProductStats>(
    "GET",
    `/api/v1/experts/me/products/${encodeURIComponent(productId)}/stats`,
    withAuthCookies(),
  );
}

export type CouponKind = "percent" | "fixed";
export type ExpertCouponStatus = "live" | "paused" | "scheduled" | "expired" | "used_up" | "archived";

/** A coupon Mastery approved for the expert, with how often it was used (counts only, no money). */
export type ExpertCoupon = {
  promotion_id: string;
  code: string;
  kind: CouponKind;
  /** Percent ("20") or USD off ("15.00"). */
  value: string;
  products: { product_id: string; title: string | null }[];
  usage_limit: number | null;
  per_customer_limit: number | null;
  starts_at: string | null;
  ends_at: string | null;
  status: ExpertCouponStatus;
  uses: number;
  pending_uses: number;
  customers: number;
  created_at: string | null;
};

/** A course a new coupon request can cover. */
export type CouponProduct = { product_id: string; title: string | null; product_type: string | null; status: string | null; is_primary: boolean };

export type ExpertCoupons = { coupons: ExpertCoupon[]; products: CouponProduct[] };

/** What a `coupon` change request holds. */
export type CouponRequestPayload = {
  code: string;
  kind: CouponKind;
  value: string;
  product_ids: string[];
  usage_limit: number | null;
  per_customer_limit: number | null;
  starts_at: string | null;
  ends_at: string | null;
  note: string | null;
};

export function getExpertCoupons() {
  return customerRequest<ExpertCoupons>("GET", "/api/v1/experts/me/coupons", withAuthCookies());
}

/** Stops one of my coupons at once; starting it again is a new request. */
export function stopExpertCoupon(promotionId: string) {
  return customerRequest<void>("POST", `/api/v1/experts/me/coupons/${encodeURIComponent(promotionId)}/stop`, withAuthCookies());
}

export type ShareBucket = { visits: number; orders: number };
export type ExpertShareStats = {
  days: number;
  visits: number;
  visitors: number;
  signed_in: number;
  orders: number;
  by_source: (ShareBucket & { source: string })[];
  by_campaign: (ShareBucket & { campaign: string })[];
  by_page: (ShareBucket & { page_path: string })[];
  daily: { day: string; visits: number }[];
};

/** Visits my share links brought and the paid orders of my products that followed (counts only). */
export function getExpertShareStats(days: number) {
  return customerRequest<ExpertShareStats>("GET", `/api/v1/experts/me/share/stats?days=${days}`, withAuthCookies());
}

export type ShareImageFormat = "landscape" | "square" | "story";
export type ShareImageItem = { item_type: "product" | "post" | "profile"; item_id?: string | null };

/** Same-origin URL of a share image (PNG) of one of my items; usable as an `<img>` src and a download link. */
export function shareImageUrl(item: ShareImageItem, format: ShareImageFormat, couponId?: string | null): string {
  const params = new URLSearchParams({ item_type: item.item_type, format });
  if (item.item_id) params.set("item_id", item.item_id);
  if (couponId) params.set("coupon_id", couponId);
  return `/api/b2c/experts/me/share/image?${params.toString()}`;
}

export type ExpertAgentStatus = { enabled: boolean; turns_today: number; daily_turns: number };

export function getExpertAgentStatus() {
  return customerRequest<ExpertAgentStatus>("GET", "/api/v1/experts/me/agent/status", withAuthCookies());
}

const AGENT = "/api/v1/experts/me/agent";

export type ExpertAgentChanged = { target_type: "profile" | "page_document" | "blog_post" | "product_page"; target_id: string | null; change_request_id: string; title: string };

export type ExpertConversationSummary = { conversation_id: string; title: string | null; turns: number; updated_at: string };

export type ExpertConversationTurn = {
  turn_id: string;
  message: string;
  answer: string | null;
  question: { question: string; options: string[] } | null;
  suggestions: string[];
  changed: ExpertAgentChanged[];
  page: string | null;
  /** The «تم تلخيص المحادثة السابقة» marker goes above this turn. */
  summarized: boolean;
  created_at: string;
};

export type ExpertConversation = ExpertConversationSummary & { items: ExpertConversationTurn[]; summary_version: number };

export function listExpertConversations() {
  return customerRequest<ExpertConversationSummary[]>("GET", `${AGENT}/conversations`, withAuthCookies());
}

export function getExpertConversation(conversationId: string) {
  return customerRequest<ExpertConversation>("GET", `${AGENT}/conversations/${encodeURIComponent(conversationId)}`, withAuthCookies());
}

export function deleteExpertConversation(conversationId: string) {
  return customerRequest<void>("DELETE", `${AGENT}/conversations/${encodeURIComponent(conversationId)}`, withAuthCookies());
}

export type ExpertMemoryKind = "audience" | "focus" | "preference" | "style";

export type ExpertMemoryItem = {
  memory_id: string;
  kind: ExpertMemoryKind;
  text: string;
  /** pending_confirm: the assistant's guess, used only once the expert confirms it. */
  status: "active" | "pending_confirm";
  source: "expert" | "agent";
  created_at: string | null;
  updated_at: string | null;
};

export type ExpertMemory = { enabled: boolean; items: ExpertMemoryItem[]; kinds: ExpertMemoryKind[]; limit: number };

export function getExpertMemory() {
  return customerRequest<ExpertMemory>("GET", `${AGENT}/memory`, withAuthCookies());
}

export function addExpertMemory(kind: ExpertMemoryKind, text: string) {
  return customerRequest<ExpertMemoryItem>("POST", `${AGENT}/memory`, { ...withAuthCookies(), body: { kind, text } });
}

export function editExpertMemory(memoryId: string, text: string) {
  return customerRequest<ExpertMemoryItem>("PATCH", `${AGENT}/memory/${encodeURIComponent(memoryId)}`, { ...withAuthCookies(), body: { text } });
}

export function confirmExpertMemory(memoryId: string) {
  return customerRequest<ExpertMemoryItem>("POST", `${AGENT}/memory/${encodeURIComponent(memoryId)}/confirm`, withAuthCookies());
}

export function forgetExpertMemory(memoryId: string) {
  return customerRequest<void>("DELETE", `${AGENT}/memory/${encodeURIComponent(memoryId)}`, withAuthCookies());
}

export function forgetAllExpertMemory() {
  return customerRequest<{ removed: number }>("DELETE", `${AGENT}/memory`, withAuthCookies());
}

export function setExpertMemoryEnabled(enabled: boolean) {
  return customerRequest<void>("PUT", `${AGENT}/memory/settings`, { ...withAuthCookies(), body: { enabled } });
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
  agentMemory: () => [...expertWorkspaceKeys.all, "agent-memory"] as const,
  consultationPages: () => [...expertWorkspaceKeys.all, "consultation-pages"] as const,
  consultationReadme: (productId: string) => [...expertWorkspaceKeys.all, "consultation-readme", productId] as const,
  currentPage: () => [...expertWorkspaceKeys.all, "current-page"] as const,
  productStats: (productId: string) => [...expertWorkspaceKeys.all, "product-stats", productId] as const,
  coupons: () => [...expertWorkspaceKeys.all, "coupons"] as const,
  shareStats: (days: number) => [...expertWorkspaceKeys.all, "share-stats", days] as const,
};

export const expertWorkspaceQueries = {
  products: () => queryOptions({ queryKey: expertWorkspaceKeys.products(), queryFn: listExpertProducts }),
  posts: () => queryOptions({ queryKey: expertWorkspaceKeys.posts(), queryFn: listExpertPosts }),
  categories: () =>
    queryOptions({ queryKey: expertWorkspaceKeys.categories(), queryFn: listBlogCategoryOptions, staleTime: 10 * 60_000 }),
  agentStatus: () => queryOptions({ queryKey: expertWorkspaceKeys.agentStatus(), queryFn: getExpertAgentStatus }),
  agentMemory: () => queryOptions({ queryKey: expertWorkspaceKeys.agentMemory(), queryFn: getExpertMemory }),
  consultationPages: () => queryOptions({ queryKey: expertWorkspaceKeys.consultationPages(), queryFn: listConsultationPages }),
  consultationReadme: (productId: string) =>
    queryOptions({
      queryKey: expertWorkspaceKeys.consultationReadme(productId),
      queryFn: () => getConsultationReadme(productId),
      staleTime: Infinity,
    }),
  currentPage: () => queryOptions({ queryKey: expertWorkspaceKeys.currentPage(), queryFn: getExpertCurrentPage, staleTime: Infinity }),
  productStats: (productId: string) =>
    queryOptions({ queryKey: expertWorkspaceKeys.productStats(productId), queryFn: () => getExpertProductStats(productId), staleTime: 5 * 60_000 }),
  coupons: () => queryOptions({ queryKey: expertWorkspaceKeys.coupons(), queryFn: getExpertCoupons }),
  shareStats: (days: number) =>
    queryOptions({ queryKey: expertWorkspaceKeys.shareStats(days), queryFn: () => getExpertShareStats(days), staleTime: 60_000 }),
};
