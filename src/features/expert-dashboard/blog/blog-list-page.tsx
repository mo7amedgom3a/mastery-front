"use client";

import { useQuery } from "@tanstack/react-query";
import { Eye, PenSquare, Plus } from "lucide-react";

import { AppLink } from "@/components/ui/app-link";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { DashboardPanel } from "@/features/student-dashboard/components/dashboard-panel";
import { expertChangeQueries } from "@/lib/api/expert-changes";
import { expertWorkspaceQueries } from "@/lib/api/expert-workspace";
import { formatNumber } from "@/lib/format";

import { StatusPill } from "../changes-page";

const dateFormat = new Intl.DateTimeFormat("ar", { dateStyle: "medium" });
const POST_STATUS: Record<string, string> = { published: "منشور", draft: "غير منشور", scheduled: "مجدول", archived: "مؤرشف" };

/** The expert's posts and the new posts they are writing. */
export function ExpertBlogListPage() {
  const posts = useQuery(expertWorkspaceQueries.posts());
  const changes = useQuery(expertChangeQueries.list());
  const newDrafts = (changes.data ?? []).filter(
    (item) => item.target_type === "blog_post" && !item.target_id && (item.status === "draft" || item.status === "submitted"),
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 max-w-[60ch] text-sm text-fg-muted">اكتب مقالًا جديدًا أو عدّل مقالاتك المنشورة. لا يُنشر شيء قبل مراجعة فريق ماستري.</p>
        <AppLink href={routes.expertStudioBlogNew} className="ma-btn ma-btn--primary gap-1.5">
          <Plus aria-hidden size={16} />
          مقال جديد
        </AppLink>
      </div>

      {newDrafts.length ? (
        <DashboardPanel id="expert-blog-drafts" title="مقالات جديدة قيد الكتابة">
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {newDrafts.map((item) => (
              <li key={item.change_request_id} className="flex flex-wrap items-center gap-3 rounded-ctl border border-line p-3">
                <AppLink href={`${routes.expertStudioBlogNew}?draft=${item.change_request_id}` as typeof routes.expertStudioBlogNew} className="ma-link font-semibold">
                  <bdi>{item.title}</bdi>
                </AppLink>
                <StatusPill status={item.status} />
                <span className="ms-auto text-xs text-fg-muted">{dateFormat.format(new Date(item.updated_at))}</span>
              </li>
            ))}
          </ul>
        </DashboardPanel>
      ) : null}

      <DashboardPanel id="expert-blog-posts" title="مقالاتي">
        {posts.isPending ? (
          <div className="flex flex-col gap-3"><Skeleton className="h-20" /><Skeleton className="h-20" /></div>
        ) : posts.isError ? (
          <div className="ma-alert ma-alert--warning" role="alert"><p className="ma-alert__text">تعذّر تحميل المقالات. حدّث الصفحة.</p></div>
        ) : posts.data.length === 0 ? (
          <p className="m-0 text-fg-muted">لم تنشر مقالات بعد. ابدأ بمقال جديد، ويمكن للمساعد الذكي مساعدتك في كتابته.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {posts.data.map((post) => (
              <li key={post.post_id} className="flex flex-wrap items-center gap-4 rounded-ctl border border-line p-3">
                <div className="h-16 w-24 shrink-0 overflow-hidden rounded-ctl bg-surface-alt">
                  {post.cover_image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- blog covers come from several CDNs
                    <img src={post.cover_image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
                  ) : null}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="m-0 font-semibold"><bdi>{post.title}</bdi></p>
                  <p className="m-0 flex flex-wrap gap-x-2 text-xs text-fg-muted">
                    <span>{POST_STATUS[post.status] ?? post.status}</span>
                    {post.published_at ? <span>· {dateFormat.format(new Date(post.published_at))}</span> : null}
                    <span className="inline-flex items-center gap-1">· <Eye aria-hidden size={12} /> {formatNumber(post.views_count)}</span>
                    {post.open_change_status ? <span>· لديك تعديل {post.open_change_status === "submitted" ? "بانتظار المراجعة" : "محفوظ كمسودة"}</span> : null}
                  </p>
                </div>
                <div className="flex gap-2">
                  {post.status === "published" ? (
                    <AppLink href={routes.blogPost(post.slug)} target="_blank" rel="noopener" className="ma-btn ma-btn--soft ma-btn--sm">عرض</AppLink>
                  ) : null}
                  <AppLink href={routes.expertStudioBlog(post.post_id)} className="ma-btn ma-btn--soft ma-btn--sm gap-1">
                    <PenSquare aria-hidden size={14} />
                    تعديل
                  </AppLink>
                </div>
              </li>
            ))}
          </ul>
        )}
      </DashboardPanel>
    </div>
  );
}
