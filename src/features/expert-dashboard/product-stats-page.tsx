"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight, ExternalLink, Star } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { AppLink } from "@/components/ui/app-link";
import { ChartContainer, ChartTooltip, ChartTooltipContent, kitColor, rtlXAxis, rtlYAxis, type ChartConfig } from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { StatGrid } from "@/features/student-dashboard/components/stat-grid";
import { productTypeLabel } from "@/features/student-dashboard/model/products";
import { expertWorkspaceQueries, type ExpertProductStats } from "@/lib/api/expert-workspace";
import { productHref } from "@/lib/catalog/product-href";
import { formatDate, formatNumber } from "@/lib/format";

const monthName = new Intl.DateTimeFormat("ar", { month: "short", timeZone: "UTC" });

const chartConfig = {
  new_learners: { label: "متعلمون جدد", color: kitColor("coral") },
  orders: { label: "طلبات مدفوعة", color: kitColor("sky") },
} satisfies ChartConfig;

function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

/** `/expert/products/[productId]`: one of the expert's products in numbers, read-only. */
export function ProductStatsPage({ productId }: { productId: string }) {
  const stats = useQuery(expertWorkspaceQueries.productStats(productId));
  return (
    <div className="flex flex-col gap-6">
      <AppLink href={routes.expertProducts} className="ma-link inline-flex items-center gap-1 self-start text-sm no-underline">
        <ChevronRight aria-hidden className="size-4 fill-none" />
        منتجاتي
      </AppLink>
      {stats.isPending ? (
        <div className="flex flex-col gap-4"><Skeleton className="h-16" /><Skeleton className="h-28" /><Skeleton className="h-64" /></div>
      ) : stats.isError ? (
        <div className="ma-alert ma-alert--warning" role="alert">
          <p className="ma-alert__text">تعذّر تحميل الإحصاءات. تأكد أن المنتج من منتجاتك ثم حدّث الصفحة.</p>
        </div>
      ) : (
        <StatsBody stats={stats.data} />
      )}
    </div>
  );
}

function StatsBody({ stats }: { stats: ExpertProductStats }) {
  const href = stats.status === "published" ? productHref(stats, stats.title ?? stats.slug) : null;
  const months = stats.monthly.map((row) => ({ ...row, label: monthName.format(new Date(`${row.month}-01T00:00:00Z`)) }));
  const hasOrders = stats.monthly.some((row) => row.orders > 0);
  const progress = stats.progress;
  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="m-0 text-sm text-fg-muted">
            {productTypeLabel(stats.product_type)} · {stats.status === "published" ? "منشور" : "غير منشور"}
          </p>
          <h1 className="m-0 text-2xl font-bold"><bdi>{stats.title ?? stats.slug}</bdi></h1>
          <p className="m-0 text-sm text-fg-muted">أرقام للاطلاع فقط: أعداد ومتوسطات بلا أسماء متعلمين ولا مبالغ.</p>
        </div>
        {href ? (
          <AppLink href={href} target="_blank" rel="noopener" className="ma-btn ma-btn--soft ma-btn--sm gap-1.5 no-underline">
            <ExternalLink aria-hidden size={14} />
            صفحته على الموقع
          </AppLink>
        ) : null}
      </header>

      <StatGrid
        columns={4}
        stats={[
          { label: "متعلمون لديهم وصول", value: formatNumber(stats.learners), hint: `من ${formatNumber(stats.learners_all_time)} منذ البداية` },
          { label: "طلبات مدفوعة", value: formatNumber(stats.orders) },
          { label: "شهادات صدرت", value: formatNumber(stats.certificates) },
          {
            label: "التقييم",
            value: stats.rating !== null ? stats.rating.toFixed(1) : "—",
            hint: stats.reviews ? `${formatNumber(stats.reviews)} تقييم` : "لا تقييمات بعد",
          },
        ]}
      />

      <section aria-labelledby="stats-monthly" className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-5">
        <h2 id="stats-monthly" className="m-0 text-lg font-bold">آخر 12 شهرًا</h2>
        <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
          <BarChart data={months} margin={{ top: 8, left: 4, right: 4 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" {...rtlXAxis} />
            <YAxis {...rtlYAxis} allowDecimals={false} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Bar dataKey="new_learners" fill="var(--color-new_learners)" radius={[4, 4, 0, 0]} />
            {hasOrders ? <Bar dataKey="orders" fill="var(--color-orders)" radius={[4, 4, 0, 0]} /> : null}
          </BarChart>
        </ChartContainer>
        <p className="m-0 text-xs text-fg-muted">
          المتعلمون الجدد حسب شهر حصولهم على الوصول{hasOrders ? "، والطلبات المدفوعة حسب شهر الطلب" : ""}.
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="stats-progress" className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-5">
          <h2 id="stats-progress" className="m-0 text-lg font-bold">تقدّم المتعلمين</h2>
          {progress.tracked === 0 ? (
            <p className="m-0 text-sm text-fg-muted">لا توجد بيانات تقدّم لهذا المنتج بعد (تُحدَّث من منصة التعلّم).</p>
          ) : (
            <>
              <p className="m-0 text-sm">
                متوسط التقدّم <strong className="tabular-nums">{progress.average ?? 0}%</strong> لـ{formatNumber(progress.tracked)} متعلم،
                منهم {formatNumber(progress.active_30d)} نشطون في آخر 30 يومًا.
              </p>
              <div className="flex h-3 overflow-hidden rounded-full bg-surface-alt" aria-hidden>
                <span className="bg-[var(--green)]" style={{ width: `${percent(progress.completed, progress.tracked)}%` }} />
                <span className="bg-[var(--yellow)]" style={{ width: `${percent(progress.in_progress, progress.tracked)}%` }} />
              </div>
              <dl className="m-0 grid grid-cols-3 gap-3 text-sm">
                {[
                  ["أكملوا", progress.completed, "bg-[var(--green)]"],
                  ["قيد التعلّم", progress.in_progress, "bg-[var(--yellow)]"],
                  ["لم يبدؤوا", progress.not_started, "bg-surface-alt"],
                ].map(([label, value, swatch]) => (
                  <div key={label as string} className="flex flex-col gap-0.5">
                    <dt className="flex items-center gap-1.5 text-fg-muted">
                      <span aria-hidden className={`size-2.5 rounded-full ${swatch}`} />
                      {label}
                    </dt>
                    <dd className="m-0 font-bold tabular-nums">
                      {formatNumber(value as number)} <span className="text-xs font-normal text-fg-muted">({percent(value as number, progress.tracked)}%)</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </section>

        <section aria-labelledby="stats-ratings" className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-5">
          <h2 id="stats-ratings" className="m-0 text-lg font-bold">التقييمات</h2>
          {stats.reviews === 0 ? (
            <p className="m-0 text-sm text-fg-muted">لا تقييمات منشورة بعد.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {stats.rating_distribution.map((row) => (
                <li key={row.stars} className="grid grid-cols-[3rem_1fr_3rem] items-center gap-2 text-sm">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    {row.stars} <Star aria-hidden className="size-3.5 fill-[var(--yellow)] text-[var(--yellow)]" />
                  </span>
                  <span className="h-2 overflow-hidden rounded-full bg-surface-alt" aria-hidden>
                    <span className="block h-full bg-[var(--yellow)]" style={{ width: `${percent(row.count, stats.reviews)}%` }} />
                  </span>
                  <span className="text-end tabular-nums text-fg-muted">{formatNumber(row.count)}</span>
                </li>
              ))}
            </ul>
          )}
          {stats.recent_reviews.length ? (
            <div className="flex flex-col gap-3 border-t border-line pt-4">
              <h3 className="m-0 text-sm font-bold">أحدث التعليقات</h3>
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {stats.recent_reviews.map((review, index) => (
                  <li key={index} className="flex flex-col gap-1 text-sm">
                    <span className="text-xs text-fg-muted">
                      {"★".repeat(review.rating)} · {formatDate(review.created_at)}
                    </span>
                    <p className="m-0 whitespace-pre-line"><bdi>{review.comment}</bdi></p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      </div>
    </>
  );
}
