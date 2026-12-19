import { ArrowLeft } from "lucide-react";

import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import type { LearningPath, LearningPathSummary } from "@/lib/api/learning-paths";
import { cn } from "@/lib/cn";
import { formatCalendarDate, formatCount, formatNumber } from "@/lib/format";

import { countedSteps, isDone, STAGE_FORMS, STEP_FORMS } from "../../model/path";
import { isRunning } from "../../model/status";
import { money } from "../../ui/price-line";
import { ProgressCount } from "../../ui/progress-count";
import { StatusChip } from "../../ui/status-chip";
import { STEP_KIND_ICONS } from "../../ui/step-type-icon";

/** The light shape the hub and compare views use, from a full path or the home's summaries. */
export type PathCardData = LearningPathSummary;

export function toCardData(path: LearningPath): PathCardData {
  const counted = countedSteps(path);
  const kinds: Record<string, number> = {};
  for (const step of counted) kinds[step.kind] = (kinds[step.kind] ?? 0) + 1;
  const dates = counted.flatMap((step) => [step.target_start, step.target_end]).filter((date): date is string => Boolean(date)).sort();
  return {
    path_id: path.path_id,
    status: path.status,
    title: path.title,
    version: path.version,
    progress_percent: path.progress_percent,
    created_by_type: path.created_by_type,
    created_at: path.created_at,
    track_label: path.track_label,
    supersedes_path_id: path.supersedes_path_id ?? null,
    weekly_hours: path.weekly_hours,
    budget: path.budget,
    currency_code: path.currency_code,
    total: path.pricing.total,
    list_total: path.pricing.list_total,
    phases: new Set(path.steps.map((step) => step.phase)).size,
    steps: counted.length,
    done_steps: counted.filter(isDone).length,
    kinds,
    starts_on: dates[0] ?? null,
    ends_on: dates.at(-1) ?? null,
  };
}

/** One path on the hub: what it is, where the student is, what it costs, and one way in. */
export function PathCard({ path, highlight = false }: { path: PathCardData; highlight?: boolean }) {
  const running = isRunning(path.status) || path.status === "completed";
  const href = path.status === "draft" ? routes.studentLearningPathEdit(path.path_id) : routes.studentLearningPathDetail(path.path_id);
  return (
    <article className={cn("flex flex-col gap-3 rounded-panel border bg-surface p-4 md:p-5", highlight ? "border-accent/60" : "border-line")}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
        <StatusChip status={path.status} />
        {path.status === "draft" && path.supersedes_path_id ? <span>تعديل على مسارك النشط</span> : null}
        {path.version > 1 ? <span>النسخة {formatNumber(path.version)}</span> : null}
        {path.created_at ? <span>· {formatCalendarDate(path.created_at.slice(0, 10))}</span> : null}
      </div>
      <h3 className="m-0 text-lg leading-[1.45] font-bold">{path.title}</h3>
      {path.track_label ? <p className="m-0 -mt-2 text-sm text-fg-muted">{path.track_label}</p> : null}
      {running ? <ProgressCount done={path.done_steps} total={path.steps} /> : null}
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-fg-muted">المراحل</dt>
          <dd className="m-0">{formatCount(path.phases, STAGE_FORMS)}</dd>
        </div>
        <div>
          <dt className="text-xs text-fg-muted">الخطوات</dt>
          <dd className="m-0">{formatCount(path.steps, STEP_FORMS)}</dd>
        </div>
        <div>
          <dt className="text-xs text-fg-muted">التكلفة</dt>
          <dd className="m-0">{path.total > 0 ? money(path.total, path.currency_code) : "بدون تكلفة"}</dd>
        </div>
        <div>
          <dt className="text-xs text-fg-muted">ينتهي</dt>
          <dd className="m-0">{path.ends_on ? formatCalendarDate(path.ends_on) : "—"}</dd>
        </div>
      </dl>
      {path.kinds && Object.keys(path.kinds).length > 0 ? (
        <ul aria-label="أنواع الخطوات" className="m-0 flex list-none flex-wrap gap-3 p-0 text-xs text-fg-muted">
          {Object.entries(path.kinds).map(([kind, count]) => {
            const Icon = STEP_KIND_ICONS[kind];
            return Icon ? (
              <li key={kind} className="flex items-center gap-1">
                <Icon aria-hidden="true" className="size-3.5 fill-none text-accent" />
                {formatNumber(count)}
              </li>
            ) : null;
          })}
        </ul>
      ) : null}
      <ButtonLink href={href} variant={highlight ? "primary" : "soft"} size="sm" className="self-start">
        {path.status === "draft" ? "متابعة التعديل" : "افتح المسار"}
        <ArrowLeft aria-hidden="true" className="size-4" />
      </ButtonLink>
    </article>
  );
}
