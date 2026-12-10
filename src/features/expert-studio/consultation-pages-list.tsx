"use client";

import { useQuery } from "@tanstack/react-query";
import { MessagesSquare, PencilRuler } from "lucide-react";

import { AppLink } from "@/components/ui/app-link";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { StudentPageHeader } from "@/features/student-dashboard/components/student-page-header";
import { StatusPill } from "@/features/expert-dashboard/changes-page";
import { expertWorkspaceQueries } from "@/lib/api/expert-workspace";

/** `/expert/consultation-pages`: the consultations the expert gives, each opening its page studio. */
export function ConsultationPagesList() {
  const pages = useQuery(expertWorkspaceQueries.consultationPages());
  return (
    <section aria-labelledby="expert-consultation-pages-title" className="flex flex-col gap-6">
      <StudentPageHeader
        id="expert-consultation-pages-title"
        title="صفحات الاستشارات"
        lead="صمّم صفحة كل استشارة تقدّمها في الاستوديو: لمن تناسب، وماذا يحصل عليه العميل، وكيف تسير الجلسة. تُنشر بعد مراجعة فريق ماستري."
      />
      {pages.isPending ? (
        <div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-32" /><Skeleton className="h-32" /></div>
      ) : pages.isError ? (
        <div className="ma-alert ma-alert--warning" role="alert"><p className="ma-alert__text">تعذّر تحميل استشاراتك. حدّث الصفحة.</p></div>
      ) : !pages.data.length ? (
        <div className="flex flex-col items-center gap-2 rounded-panel border border-dashed border-line p-10 text-center">
          <MessagesSquare aria-hidden className="size-8 fill-none text-fg-muted" />
          <p className="m-0 font-semibold">لا توجد استشارات باسمك بعد</p>
          <p className="m-0 text-sm text-fg-muted">عندما تُضاف لك خدمة استشارية تظهر هنا لتصمم صفحتها.</p>
        </div>
      ) : (
        <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2">
          {pages.data.map((page) => (
            <li key={page.product_id} className="flex gap-4 rounded-panel border border-line bg-surface p-4">
              <div className="size-20 shrink-0 overflow-hidden rounded-ctl bg-surface-alt">
                {page.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- dashboard thumbnail
                  <img src={page.image} alt="" className="h-full w-full object-cover" />
                ) : null}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <p className="m-0 truncate font-bold"><bdi>{page.title ?? page.slug}</bdi></p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
                  <span>{page.has_page ? "لها صفحة منشورة" : "تعرض الصفحة الافتراضية"}</span>
                  {page.open_change_status ? <StatusPill status={page.open_change_status} /> : null}
                  {page.status !== "published" ? <span>الاستشارة غير منشورة</span> : null}
                </div>
                <AppLink href={routes.expertStudioConsultation(page.product_id)} className="ma-btn ma-btn--soft ma-btn--sm mt-auto gap-1.5 self-start no-underline">
                  <PencilRuler aria-hidden className="size-4 fill-none" />
                  {page.open_change_status ? "متابعة التحرير" : "فتح الاستوديو"}
                </AppLink>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
