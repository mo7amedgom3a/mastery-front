"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { DashboardPanel } from "@/features/student-dashboard/components/dashboard-panel";
import {
  cancelExpertDraft,
  expertChangeKeys,
  expertChangeQueries,
  type ChangeStatus,
  type ChangeTargetType,
  type ExpertChangeRequest,
} from "@/lib/api/expert-changes";
import { cn } from "@/lib/cn";

import { expertSessionKey } from "./model/session";

export const TARGET_LABELS: Record<ChangeTargetType, string> = {
  profile: "الملف الشخصي",
  page_document: "صفحة الخبير",
  blog_post: "مقال",
  consultation_service: "خدمة استشارية",
  coupon: "كوبون",
  product_page: "صفحة استشارة",
};

export const STATUS_META: Record<ChangeStatus, { label: string; tone: string; help: string }> = {
  draft: { label: "مسودة", tone: "bg-surface-alt text-fg", help: "لم تُرسل للمراجعة بعد." },
  submitted: { label: "بانتظار المراجعة", tone: "bg-accent/15 text-fg", help: "يراجعها فريق ماستري الآن." },
  approved: { label: "معتمد", tone: "bg-green-600/15 text-fg", help: "اعتُمد وأصبح ظاهرًا على الموقع." },
  rejected: { label: "يحتاج تعديلًا", tone: "bg-pink/15 text-fg", help: "اقرأ ملاحظة المراجع ثم عدّل وأعد الإرسال." },
  cancelled: { label: "ملغى", tone: "bg-surface-alt text-fg-muted", help: "ألغيته أنت." },
  stale: { label: "قديم", tone: "bg-surface-alt text-fg", help: "تغيّر المحتوى الأصلي بعد أن بدأت؛ ابدأ مسودة جديدة." },
  superseded: { label: "حلّ محله غيره", tone: "bg-surface-alt text-fg-muted", help: "" },
};

const FILTERS: Array<{ value: ChangeStatus | "all"; label: string }> = [
  { value: "all", label: "الكل" },
  { value: "draft", label: "مسودات" },
  { value: "submitted", label: "بانتظار المراجعة" },
  { value: "rejected", label: "تحتاج تعديلًا" },
  { value: "approved", label: "معتمدة" },
];

const dateFormat = new Intl.DateTimeFormat("ar", { dateStyle: "medium", timeStyle: "short" });

export function StatusPill({ status }: { status: ChangeStatus }) {
  const meta = STATUS_META[status];
  return <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", meta.tone)}>{meta.label}</span>;
}

function ChangeRow({ change }: { change: ExpertChangeRequest }) {
  const queryClient = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => cancelExpertDraft(change.change_request_id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: expertChangeKeys.all });
      await queryClient.invalidateQueries({ queryKey: expertSessionKey });
    },
  });
  const active = change.status === "draft" || change.status === "submitted";
  const when = change.decided_at ?? change.submitted_at ?? change.updated_at;
  return (
    <li className="flex flex-col gap-2 rounded-ctl border border-line p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-fg-muted">{TARGET_LABELS[change.target_type]}</span>
        <StatusPill status={change.status} />
        {change.actor_type === "ai" ? <span className="text-xs text-fg-muted">· بمساعدة الذكاء الاصطناعي</span> : null}
        <time dateTime={when} className="ms-auto text-xs text-fg-muted">{dateFormat.format(new Date(when))}</time>
      </div>
      <p className="m-0 font-semibold">{change.title}</p>
      <p className="m-0 text-sm text-fg-muted">{STATUS_META[change.status].help}</p>
      {change.decision_note ? (
        <p className="m-0 rounded-ctl bg-surface-alt p-3 text-sm">ملاحظة المراجع: {change.decision_note}</p>
      ) : null}
      {active ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="ma-btn ma-btn--soft ma-btn--sm"
            disabled={cancel.isPending}
            onClick={() => cancel.mutate()}
          >
            {change.status === "submitted" ? "سحب من المراجعة وإلغاء" : "حذف المسودة"}
          </button>
        </div>
      ) : null}
    </li>
  );
}

/** Every draft the expert (or their AI helper) prepared, and where each stands in review. */
export function ExpertChangesPage() {
  const [filter, setFilter] = useState<ChangeStatus | "all">("all");
  const changes = useQuery(expertChangeQueries.list(filter === "all" ? undefined : { status: filter }));

  return (
    <div className="flex flex-col gap-6">
      <div className="ma-alert ma-alert--info" role="note">
        <p className="ma-alert__text">
          كل تعديل تجريه على ملفك أو صفحتك أو مقالاتك يُحفظ مسودة، ولا يظهر على الموقع إلا بعد أن يعتمده فريق ماستري.
          نرسل لك بريدًا عند كل قرار.
        </p>
      </div>
      <div role="group" aria-label="تصفية الطلبات" className="flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button
            key={item.value}
            type="button"
            aria-pressed={filter === item.value}
            onClick={() => setFilter(item.value)}
            className={cn("ma-btn ma-btn--sm", filter === item.value ? "ma-btn--primary" : "ma-btn--soft")}
          >
            {item.label}
          </button>
        ))}
      </div>
      <DashboardPanel id="expert-changes-list" title="الطلبات">
        {changes.isPending ? (
          <div className="flex flex-col gap-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
        ) : changes.isError ? (
          <div className="ma-alert ma-alert--warning" role="alert"><p className="ma-alert__text">تعذّر تحميل الطلبات. حدّث الصفحة.</p></div>
        ) : changes.data.length === 0 ? (
          <p className="m-0 text-fg-muted">لا توجد طلبات هنا بعد.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {changes.data.map((change) => <ChangeRow key={change.change_request_id} change={change} />)}
          </ul>
        )}
      </DashboardPanel>
    </div>
  );
}
