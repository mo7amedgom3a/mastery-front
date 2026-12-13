"use client";

import { ArrowLeft, Clock } from "lucide-react";
import { useState } from "react";

import { AppLink } from "@/components/ui/app-link";
import { FilterChips } from "@/components/ui/filter-chips";
import { routes } from "@/config/routes";

export type LabTeaser = {
  slug: string;
  title: string;
  tagline: string;
  field: string;
  minutes: number;
  difficulty: string;
};

const SHOWN = 3;

/** Visitors pick their field and see labs from it, instead of one support-only demo (BUG-015). */
export function LabsFieldPicker({ labs }: { labs: readonly LabTeaser[] }) {
  const fields = [...new Set(labs.map((lab) => lab.field))];
  const [field, setField] = useState<string | null>(null);
  const shown = (field ? labs.filter((lab) => lab.field === field) : labs).slice(0, SHOWN);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <p className="m-0 text-sm font-bold">اختر مجالك وجرّب مختبراً منه:</p>
        <FilterChips
          label="تصفية المختبرات حسب المجال"
          filters={fields.map((name) => ({ key: name, label: name }))}
          activeKey={field}
          onSelect={setField}
          allLabel="كل المجالات"
        />
      </div>
      <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-3">
        {shown.map((lab) => (
          <li key={lab.slug}>
            <AppLink
              href={routes.lab(lab.slug)}
              className="group flex h-full flex-col gap-3 rounded-panel border border-line bg-surface p-5 transition-colors hover:border-line-strong"
            >
              <span className="flex items-center justify-between gap-2 text-xs text-fg-muted">
                <span className="ma-tag ma-tag--soft">{lab.field}</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock aria-hidden="true" className="size-3.5 fill-none" />
                  {lab.minutes} د · {lab.difficulty}
                </span>
              </span>
              <span className="text-base font-bold leading-snug">{lab.title.replace(/^رحلة نقطة \d+:\s*/, "")}</span>
              <span className="text-sm leading-6 text-fg-muted">{lab.tagline}</span>
              <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
                ادخل المختبر
                <ArrowLeft aria-hidden="true" className="ma-icon-dir size-4 fill-none transition-transform group-hover:-translate-x-1 motion-reduce:transition-none" />
              </span>
            </AppLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
