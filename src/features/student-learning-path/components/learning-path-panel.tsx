"use client";

import { useQuery } from "@tanstack/react-query";

import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { DashboardActionLink } from "@/features/student-dashboard/components/dashboard-action-link";
import { DashboardPanel } from "@/features/student-dashboard/components/dashboard-panel";
import { learningPathQueries } from "@/lib/api/learning-paths";
import { formatNumber } from "@/lib/format";

import { STEP_KIND_LABELS } from "../model/labels";

/** Dashboard card: the current AI path and its next step, or an invite to build one. Hidden while the feature is off. */
export function LearningPathPanel() {
  const home = useQuery(learningPathQueries.home());
  if (home.isError || (home.data && !home.data.enabled)) return null;

  const path = home.data?.current;
  const next = path?.steps.find((step) => step.status !== "done" && step.status !== "skipped");

  return (
    <DashboardPanel
      id="learning-path-panel-title"
      title="مسار التعلّم"
      action={path ? <DashboardActionLink href={routes.studentLearningPath()}>عرض المسار</DashboardActionLink> : undefined}
    >
      {home.isPending ? (
        <Skeleton className="h-20" />
      ) : !path ? (
        <div className="flex flex-col items-start gap-3">
          <p className="m-0 text-sm text-fg-muted">دع المخطِّط الذكي يبني لك مسارًا من تقدّمك وهدفك وميزانيتك، بخصم شخصي.</p>
          <ButtonLink href={routes.studentLearningPath()} variant="soft" size="sm">
            ابنِ مساري
          </ButtonLink>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="m-0 font-medium">{path.title}</p>
          {path.status === "active" ? (
            <div className="flex items-center gap-3">
              <div
                role="progressbar"
                aria-label="تقدّمك في المسار"
                aria-valuenow={path.progress_percent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2 flex-1 overflow-hidden rounded-full bg-surface-alt"
              >
                <div className="h-full rounded-full bg-green" style={{ inlineSize: `${path.progress_percent}%` }} />
              </div>
              <bdi dir="ltr" className="text-sm">{formatNumber(path.progress_percent)}%</bdi>
            </div>
          ) : (
            <p className="m-0 text-sm text-fg-muted">مسار مقترح بانتظار موافقتك.</p>
          )}
          {next ? (
            <p className="m-0 text-sm">
              <span className="text-fg-muted">الخطوة التالية: </span>
              {STEP_KIND_LABELS[next.kind] ?? next.kind} · {next.title}
            </p>
          ) : null}
        </div>
      )}
    </DashboardPanel>
  );
}
