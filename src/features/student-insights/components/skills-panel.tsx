"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { DashboardPanel } from "@/features/student-dashboard/components/dashboard-panel";
import { ProgressTrack } from "@/features/student-dashboard/components/progress-track";
import type { InsightsSkill } from "@/lib/api/insights";
import { formatNumber } from "@/lib/format";

import { formatPercent } from "../model/format";
import { ChartSummary, PanelEmpty } from "./panel-states";
import { RadialMap } from "./radial-map";

const MAX_SKILLS = 8;

function programs(count: number): string {
  if (count === 0) return "لا برامج تملكها تغطيها بعد";
  if (count === 1) return "برنامج واحد تملكه يغطيها";
  if (count === 2) return "برنامجان تملكهما يغطيانها";
  return `${formatNumber(count)} برامج تملكها تغطيها`;
}

/**
 * How far the student's programs take them on each target skill from onboarding, as a skill map:
 * «مهاراتك» in the middle, one branch per skill, thicker as its coverage grows. A skill opens to its
 * coverage, the programs behind it and the next step. Works from one skill up.
 */
export function SkillsPanel({ skills }: { skills: InsightsSkill[] }) {
  const rows = skills.slice(0, MAX_SKILLS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = rows.find((row) => row.skill_id === selectedId) ?? null;
  const covered = rows.filter((row) => row.products > 0);
  const average = covered.length ? Math.round(covered.reduce((sum, row) => sum + row.coverage, 0) / covered.length) : 0;
  const notStarted = covered.length > 0 && covered.every((row) => row.coverage === 0);

  return (
    <DashboardPanel
      id="insights-skills-title"
      title="خريطة مهاراتك"
      subtitle="مدى تقدّمك في المهارات التي اخترتها، عبر البرامج التي تغطيها"
    >
      {rows.length === 0 ? (
        <PanelEmpty
          action={
            <ButtonLink href={routes.studentProfile} variant="ghost" size="sm">
              اختر مهاراتك
            </ButtonLink>
          }
        >
          لم تحدّد مهارات تستهدفها بعد.
        </PanelEmpty>
      ) : (
        <>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-fg-muted">
            <span>
              <span className="font-bold text-fg tabular-nums">{formatNumber(rows.length)}</span> مهارات تستهدفها
            </span>
            <span>
              <span className="font-bold text-fg tabular-nums">{formatNumber(covered.length)}</span> تغطيها برامجك
            </span>
            <span>
              متوسط التقدّم <span className="font-bold text-fg tabular-nums">{formatNumber(average)}٪</span>
            </span>
          </div>

          <RadialMap
            centre="مهاراتك"
            color="purple"
            selectedId={selected?.skill_id ?? null}
            onSelect={(id) => setSelectedId((current) => (current === id ? null : id))}
            nodes={rows.map((row) => ({
              id: row.skill_id,
              weight: row.products ? 0.15 + (row.coverage / 100) * 0.85 : 0,
              ariaLabel: `${row.name}: ${formatNumber(Math.round(row.coverage))}٪`,
              label: (
                <span className="flex min-w-28 flex-col gap-1">
                  <span className="line-clamp-2">{row.name}</span>
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-(--fill-soft)">
                      <motion.span
                        className="absolute inset-y-0 start-0 rounded-full bg-purple"
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(row.coverage, 0)}%` }}
                        transition={{ delay: 0.6, duration: 0.7, ease: "easeOut" }}
                      />
                    </span>
                    <span className="text-xs tabular-nums">{formatNumber(Math.round(row.coverage))}٪</span>
                  </span>
                </span>
              ),
            }))}
          />
          <ChartSummary>{rows.map((row) => `${row.name}: ${formatNumber(Math.round(row.coverage))}٪`).join("؛ ")}</ChartSummary>

          <AnimatePresence>
            {selected ? (
              <motion.div
                key={selected.skill_id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.2 }}
                className="flex flex-col gap-3 rounded-ctl border border-line bg-surface-alt p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-col">
                    <span className="font-bold">{selected.name}</span>
                    <span className="text-[13px] text-fg-muted">{programs(selected.products)}</span>
                  </div>
                  <button type="button" onClick={() => setSelectedId(null)} aria-label="إغلاق التفاصيل" className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0">
                    <X aria-hidden="true" className="size-4 text-fg-muted" />
                  </button>
                </div>
                <ProgressTrack value={selected.coverage} label="تقدّمك فيها" valueLabel={formatPercent(selected.coverage)} />
                {selected.products === 0 ? (
                  <ButtonLink href={routes.searchFor(selected.name)} variant="secondary" size="sm" className="self-start">
                    ابحث عن برامج لهذه المهارة
                  </ButtonLink>
                ) : selected.coverage < 100 ? (
                  <ButtonLink href={routes.studentLearning} variant="secondary" size="sm" className="self-start">
                    تابع التعلّم
                  </ButtonLink>
                ) : null}
              </motion.div>
            ) : null}
          </AnimatePresence>

          {notStarted ? (
            <p className="m-0 rounded-ctl bg-(--fill-soft) px-3 py-2 text-[13px] leading-6">
              لم تبدأ بعد البرامج التي تغطي مهاراتك. ابدأ أحدها وستمتلئ الخريطة مع تقدّمك.
            </p>
          ) : null}
          {rows.some((row) => row.products === 0) ? (
            <p className="m-0 text-[13px] text-fg-muted">
              {`مهارات بلا برامج بعد: ${rows
                .filter((row) => row.products === 0)
                .map((row) => row.name)
                .join("، ")}. اخترها من الخريطة لتجد ما يغطيها.`}
            </p>
          ) : null}
        </>
      )}
    </DashboardPanel>
  );
}
