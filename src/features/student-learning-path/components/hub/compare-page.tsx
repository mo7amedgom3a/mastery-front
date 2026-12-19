"use client";

import { useQueries } from "@tanstack/react-query";
import { ArrowRight, Columns3 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { learningPathQueries, type LearningPath } from "@/lib/api/learning-paths";
import { formatCalendarDate, formatCount, formatMoney, formatNumber } from "@/lib/format";

import { INSIGHT_KIND_LABELS, STEP_KIND_LABELS } from "../../model/labels";
import { STAGE_FORMS, STEP_FORMS } from "../../model/path";
import { isRunning } from "../../model/status";
import { usePathActions } from "../../model/use-path-actions";
import { money } from "../../ui/price-line";
import { StatusChip } from "../../ui/status-chip";
import { toCardData } from "./path-card";

const MAX = 3;

/** Paths side by side: length, pace, budget, cost, what each is made of and what it addresses. */
export function ComparePage() {
  const params = useSearchParams();
  const ids = (params.get("ids") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
    .slice(0, MAX);
  const queries = useQueries({ queries: ids.map((id) => learningPathQueries.path(id)) });
  const actions = usePathActions();

  if (ids.length < 2) {
    return <EmptyState icon={Columns3} title="اختر مسارين على الأقل للمقارنة" action={<ButtonLink href={routes.studentLearningPath()}>كل مساراتي</ButtonLink>} />;
  }
  if (queries.some((query) => query.isPending)) return <Skeleton className="h-96" />;
  const paths = queries.flatMap((query) => (query.data ? [query.data] : []));
  if (paths.length < 2) {
    return <EmptyState icon={Columns3} title="تعذّر تحميل المسارات للمقارنة" action={<ButtonLink href={routes.studentLearningPath()}>كل مساراتي</ButtonLink>} />;
  }

  const kinds = [...new Set(paths.flatMap((path) => path.steps.filter((step) => step.included).map((step) => step.kind)))];
  const cards = paths.map(toCardData);
  const rows: { label: string; cell: (path: LearningPath, index: number) => ReactNode }[] = [
    { label: "الحالة", cell: (path) => <StatusChip status={path.status} /> },
    { label: "المراحل", cell: (_, i) => formatCount(cards[i].phases, STAGE_FORMS) },
    { label: "الخطوات", cell: (_, i) => formatCount(cards[i].steps, STEP_FORMS) },
    ...kinds.map((kind) => ({
      label: STEP_KIND_LABELS[kind] ?? kind,
      cell: (path: LearningPath) => formatNumber(path.steps.filter((step) => step.included && step.kind === kind).length),
    })),
    { label: "ساعات أسبوعيًا", cell: (path) => (path.weekly_hours ? formatNumber(path.weekly_hours) : "—") },
    { label: "المدة", cell: (_, i) => (cards[i].starts_on && cards[i].ends_on ? `${formatCalendarDate(cards[i].starts_on as string)} – ${formatCalendarDate(cards[i].ends_on as string)}` : "—") },
    {
      label: "الميزانية الشهرية",
      cell: (path) => (path.budget ? <bdi dir="ltr">{formatMoney(path.budget.monthly, path.budget.currency)}</bdi> : "—"),
    },
    { label: "الإجمالي", cell: (path) => <strong>{path.pricing.total > 0 ? money(path.pricing.total, path.currency_code) : "بدون تكلفة"}</strong> },
    {
      label: "تحتاج لشراء",
      cell: (path) =>
        path.pricing.to_buy_count > 0 ? (
          <>
            {formatNumber(path.pricing.to_buy_count)} · {money(path.pricing.to_buy_total, path.currency_code)}
          </>
        ) : (
          "—"
        ),
    },
    {
      label: "يعالج",
      cell: (path) => {
        const items = (path.insights ?? []).filter((item) => item.kind === "goal" || item.kind === "weakness" || item.kind === "pain_point").slice(0, 3);
        return items.length > 0 ? (
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-xs">
            {items.map((item) => (
              <li key={item.text}>
                <span className="text-fg-muted">{INSIGHT_KIND_LABELS[item.kind]}:</span> {item.text}
              </li>
            ))}
          </ul>
        ) : (
          (path.goal ?? "—")
        );
      },
    },
  ];
  const running = paths.find((path) => isRunning(path.status));

  return (
    <div className="flex flex-col gap-5">
      <Link href={routes.studentLearningPath()} className="inline-flex items-center gap-1.5 self-start text-sm text-fg-muted no-underline hover:text-fg">
        <ArrowRight aria-hidden="true" className="size-4" />
        كل مساراتي
      </Link>
      {actions.notice ? (
        <p role={actions.notice.tone === "error" ? "alert" : "status"} className={actions.notice.tone === "error" ? "m-0 text-coral" : "m-0 text-green"}>
          {actions.notice.text}
        </p>
      ) : null}
      <div className="overflow-x-auto rounded-panel border border-line">
        <table className="w-full min-w-[36rem] border-collapse text-sm">
          <caption className="sr-only">مقارنة المسارات</caption>
          <thead>
            <tr>
              <th scope="col" className="w-36 border-b border-line bg-surface-alt/60 p-3 text-start font-normal text-fg-muted">
                <span className="sr-only">البند</span>
              </th>
              {paths.map((path) => (
                <th key={path.path_id} scope="col" className="border-b border-s border-line bg-surface-alt/60 p-3 text-start align-top">
                  <Link href={routes.studentLearningPathDetail(path.path_id)} className="leading-6 font-bold text-fg no-underline hover:text-accent">
                    {path.title}
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th scope="row" className="border-b border-line p-3 text-start font-normal text-fg-muted">
                  {row.label}
                </th>
                {paths.map((path, index) => (
                  <td key={path.path_id} className="border-b border-s border-line p-3 align-top">
                    {row.cell(path, index)}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row" className="p-3 text-start font-normal text-fg-muted">
                <span className="sr-only">الإجراء</span>
              </th>
              {paths.map((path) => (
                <td key={path.path_id} className="border-s border-line p-3 align-top">
                  {path.status === "proposed" ? (
                    <div className="flex flex-col items-start gap-1">
                      <Button size="sm" disabled={actions.busy} onClick={() => actions.accept.mutate(path.path_id)}>
                        اختر هذا المسار
                      </Button>
                      {running ? <span className="text-xs text-fg-muted">يحلّ محل مسارك النشط، وتبقى خطواتك المنجزة محسوبة.</span> : null}
                    </div>
                  ) : path.status === "draft" ? (
                    <ButtonLink size="sm" variant="soft" href={routes.studentLearningPathEdit(path.path_id)}>
                      متابعة التعديل
                    </ButtonLink>
                  ) : (
                    <ButtonLink size="sm" variant="soft" href={routes.studentLearningPathDetail(path.path_id)}>
                      افتح المسار
                    </ButtonLink>
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
