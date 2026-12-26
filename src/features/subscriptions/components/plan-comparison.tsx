import { Check, Minus } from "lucide-react";
import type { ReactNode } from "react";

import { AppLink } from "@/components/ui/app-link";
import { formatNumber } from "@/lib/format";

import {
  AI_FEATURE_KEY,
  aiPointsCount,
  labsLine,
  PLAN_TYPE_LABELS,
  type Audience,
  type CatalogFeatureVM,
  type PlanCoverageVM,
  type PlanVM,
} from "../model/plans";

import { FeatureIcon } from "./feature-icon";
import { vatLine } from "./plan-card";

type Row = { key: string; label: ReactNode; cell: (plan: PlanVM) => ReactNode };

const missing = <Minus aria-label="غير متاحة" className="mx-auto size-5 fill-none text-fg-muted" />;

function programs(plan: PlanVM): ReactNode {
  const perLearner = plan.audience === "company" ? " لكل موظف" : "";
  if (plan.planType === "full_library") {
    return plan.libraryCount ? `المكتبة كاملة (${formatNumber(plan.libraryCount)} برنامجاً)` : "المكتبة كاملة";
  }
  if (plan.planType === "choose_x" && plan.selectionAllowance) {
    return `${formatNumber(plan.selectionAllowance)} برامج من اختيارك${perLearner}`;
  }
  return plan.resources.length > 0 ? `${formatNumber(plan.resources.length)} برامج محددة` : missing;
}

/**
 * Coverage lines without a row of their own: the courses row already says how many courses a plan opens, and the
 * catalog's certificate feature already says a certificate comes with every completed course.
 */
const COVERAGE_KEYS_WITHOUT_ROW = new Set(["recorded_courses", "completion_certificate"]);
/** Catalog features that say the same as a coverage row; they are skipped when the coverage rows are shown. */
const COVERAGE_FEATURE_KEYS = new Set(["full_library", "recorded_diplomas", "professional_certificates", "all_diplomas_certificates"]);

function coverageCell(item: PlanCoverageVM | undefined): ReactNode {
  if (!item) return missing;
  if (item.status === "included") {
    return (
      <span className="flex flex-col items-center gap-1">
        <Check aria-label="مشمولة" className="size-5 fill-none text-accent" />
        <span className="text-xs text-fg-muted">كلها مشمولة</span>
      </span>
    );
  }
  if (item.status === "limited") return <span className="text-sm font-bold">{item.note}</span>;
  return (
    <span className="flex flex-col items-center gap-1">
      <Minus aria-label="غير مشمولة" className="size-5 fill-none text-fg-muted" />
      <span className="text-xs text-fg-muted">{item.note}</span>
    </span>
  );
}

/** One row per coverage line the plans share (diplomas, professional certificates, live programmes, consultations…). */
function coverageRows(plans: PlanVM[]): Row[] {
  const lines = new Map<string, string>();
  for (const plan of plans) {
    for (const item of plan.coverage) {
      if (!COVERAGE_KEYS_WITHOUT_ROW.has(item.key) && !lines.has(item.key)) lines.set(item.key, item.label);
    }
  }
  return [...lines.entries()].map(([key, label]) => ({
    key: `coverage-${key}`,
    label: <span className="font-bold">{label}</span>,
    cell: (plan) => coverageCell(plan.coverage.find((item) => item.key === key)),
  }));
}

function baseRows(audience: Audience): Row[] {
  const rows: Row[] = [
    {
      key: "price",
      label: "السعر",
      cell: (plan) => (
        <span className="flex flex-col items-center gap-0.5">
          <span dir="ltr" className="font-bold">
            {plan.price}
          </span>
          {plan.perSeat ? <span className="text-xs text-fg-muted">لكل موظف</span> : null}
          {plan.perMonth ? <span className="text-xs text-fg-muted">{plan.perMonth}</span> : null}
          {plan.taxPercent > 0 ? <span className="text-xs text-fg-muted">{vatLine(plan)}</span> : null}
        </span>
      ),
    },
    { key: "interval", label: "الفوترة", cell: (plan) => (plan.interval === "year" ? "سنوية" : "شهرية") },
    { key: "type", label: "نوع الباقة", cell: (plan) => PLAN_TYPE_LABELS[plan.planType] },
    { key: "programs", label: "الدورات المسجلة", cell: programs },
    { key: "labs", label: "المختبرات التفاعلية", cell: (plan) => labsLine(plan.labs) ?? missing },
    { key: "ai-points", label: "نقاط ماستري الذكي", cell: (plan) => aiPointsCount(plan) ?? missing },
  ];
  if (audience === "company") {
    rows.push({
      key: "seats",
      label: "حجم الفريق",
      cell: (plan) =>
        plan.perSeat ? `${formatNumber(plan.minSeats)}–${formatNumber(plan.maxSeats)} موظفاً` : `حتى ${formatNumber(plan.maxSeats)}`,
    });
  }
  return rows;
}

const INTERVAL_LABELS: Record<PlanVM["interval"], string> = { month: "شهري", year: "سنوي" };

/** The admin's column label, else the title; two columns that would still read the same get their billing added. */
function columnHeadings(plans: PlanVM[]): Map<string, string> {
  const base = new Map(plans.map((plan) => [plan.id, plan.comparison.label ?? plan.title]));
  const counts = new Map<string, number>();
  for (const heading of base.values()) counts.set(heading, (counts.get(heading) ?? 0) + 1);
  return new Map(
    plans.map((plan) => {
      const heading = base.get(plan.id) ?? plan.title;
      return [plan.id, (counts.get(heading) ?? 0) > 1 ? `${heading} — ${INTERVAL_LABELS[plan.interval]}` : heading];
    }),
  );
}

/** Admin order first (lower first), then monthly before yearly, cheaper first. */
function byColumnOrder(a: PlanVM, b: PlanVM): number {
  const orderA = a.comparison.order ?? Number.POSITIVE_INFINITY;
  const orderB = b.comparison.order ?? Number.POSITIVE_INFINITY;
  if (orderA !== orderB) return orderA - orderB;
  if (a.interval !== b.interval) return a.interval === "month" ? -1 : 1;
  return a.amount - b.amount;
}

function featureRows(plans: PlanVM[], catalog: CatalogFeatureVM[]): Row[] {
  return catalog
    .filter((feature) => plans.some((plan) => plan.features.some((f) => f.key === feature.key)))
    .map((feature) => ({
      key: `feature-${feature.key}`,
      label: (
        <span className="flex items-center gap-3">
          <FeatureIcon name={feature.icon} />
          <span>
            <span className="block font-bold">{feature.title}</span>
            {feature.description ? <span className="block text-sm text-fg-muted">{feature.description}</span> : null}
          </span>
        </span>
      ),
      cell: (plan) => {
        const included = plan.features.find((f) => f.key === feature.key);
        if (!included) return missing;
        return included.value ? (
          <span className="text-sm font-bold">{included.value}</span>
        ) : (
          <Check aria-label="متاحة" className="mx-auto size-5 fill-none text-accent" />
        );
      },
    }));
}

/**
 * Every published plan of one audience side by side — price, billing, programmes, team size and the
 * catalog features — so a visitor can compare monthly and yearly plans without toggling.
 */
export function PlanComparisonTable({
  plans,
  catalog,
  audience,
  title,
  id,
}: {
  plans: PlanVM[];
  catalog: CatalogFeatureVM[];
  audience: Audience;
  title: string;
  id: string;
}) {
  const sorted = plans.filter((plan) => plan.audience === audience && !plan.comparison.hidden).toSorted(byColumnOrder);
  if (sorted.length < 2) return null;
  const headings = columnHeadings(sorted);
  const anyLabs = sorted.some((plan) => labsLine(plan.labs));
  const anyPoints = sorted.some((plan) => plan.aiPoints);
  const base = baseRows(audience).filter((row) => (row.key !== "labs" || anyLabs) && (row.key !== "ai-points" || anyPoints));
  // What each plan opens goes right under the courses row, where a visitor looks for "are diplomas included?".
  const coverage = coverageRows(sorted);
  const programsAt = base.findIndex((row) => row.key === "programs") + 1;
  const rows = [
    ...base.slice(0, programsAt),
    ...coverage,
    ...base.slice(programsAt),
    ...featureRows(
      sorted,
      catalog.filter(
        (feature) =>
          // The points row already says who has it; the coverage rows already say what is open.
          !(anyPoints && feature.key === AI_FEATURE_KEY) && !(coverage.length > 0 && COVERAGE_FEATURE_KEYS.has(feature.key)),
      ),
    ),
  ];

  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h3 id={id} className="m-0 text-xl font-bold">
        {title}
      </h3>
      <div className="overflow-x-auto rounded-panel border border-line">
        <table className="ma-compare">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr>
              <th scope="col">الباقة</th>
              {sorted.map((plan) => (
                <th key={plan.id} scope="col" className="min-w-40">
                  <span className="block font-bold text-fg">{headings.get(plan.id) ?? plan.title}</span>
                  {plan.featured ? <span className="ma-tag ma-tag--coral mt-1">الأكثر طلباً</span> : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row" className="font-normal">
                  {row.label}
                </th>
                {sorted.map((plan) => (
                  <td key={plan.id} className="text-center">
                    {row.cell(plan)}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row" className="font-normal">
                <span className="sr-only">التفاصيل</span>
              </th>
              {sorted.map((plan) => (
                <td key={plan.id} className="text-center">
                  <AppLink href={plan.href} className="ma-btn ma-btn--soft ma-btn--sm min-h-11">
                    تفاصيل الباقة
                  </AppLink>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** The comparison of each audience present in `plans` (`/subscriptions` passes individual plans only). */
export function PlanComparisonSection({ plans, catalog }: { plans: PlanVM[]; catalog: CatalogFeatureVM[] }) {
  const shown = plans.filter((plan) => !plan.comparison.hidden);
  const individual = shown.filter((plan) => plan.audience === "individual").length >= 2;
  const company = shown.filter((plan) => plan.audience === "company").length >= 2;
  if (!individual && !company) return null;
  return (
    <section id="compare" aria-labelledby="compare-title" className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h2 id="compare-title" className="m-0 text-2xl font-bold md:text-3xl">
          قارن بين الباقات
        </h2>
        <p className="m-0 text-fg-muted">كل الباقات جنباً إلى جنب: السعر والفوترة، وما تفتحه كل باقة وما لا تفتحه، ومعنى كل ميزة.</p>
      </header>
      <PlanComparisonTable plans={plans} catalog={catalog} audience="individual" title="باقات الأفراد" id="compare-individual" />
      <PlanComparisonTable plans={plans} catalog={catalog} audience="company" title="باقات الشركات" id="compare-company" />
    </section>
  );
}
