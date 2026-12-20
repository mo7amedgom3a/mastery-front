"use client";

import { LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";

import type { StudyMode } from "@/lib/api/study";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

import { MODE_SETTINGS, MODES } from "../model/copy";

export type PanelTab = "create" | "results";

/**
 * Two tabs, so what was made never hides below the form: «إنشاء» (what to make, and how to answer in the chat)
 * and «نتائجي» (what was made, and what to review).
 */
export function StudyPanel({
  tab,
  onTab,
  results,
  making,
  fresh,
  create,
  library,
  mode,
  settings,
  onMode,
  onSettings,
}: {
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  /** How many items there are, for the tab's count. */
  results: number;
  /** Something is being made now: the results tab says so. */
  making: boolean;
  /** Finished during this visit and not opened yet. */
  fresh: number;
  create: ReactNode;
  library: ReactNode;
  mode: StudyMode;
  settings: Record<string, string>;
  onMode: (mode: StudyMode) => void;
  onSettings: (settings: Record<string, string>) => void;
}) {
  const tabs: { value: PanelTab; label: string }[] = [
    { value: "create", label: "إنشاء" },
    { value: "results", label: "نتائجي" },
  ];
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div role="tablist" aria-label="أدوات المذاكرة" className="grid shrink-0 grid-cols-2 gap-1 rounded-ctl bg-(--fill-soft) p-1">
        {tabs.map((item) => {
          const selected = item.value === tab;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              id={`study-tab-${item.value}`}
              aria-selected={selected}
              aria-controls={`study-tabpanel-${item.value}`}
              onClick={() => onTab(item.value)}
              className={cn(
                "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-ctl border-0 px-3 font-[inherit] text-sm font-bold",
                selected ? "bg-surface text-fg shadow-sm" : "bg-transparent text-fg-muted hover:text-fg",
              )}
            >
              {item.label}
              {item.value === "results" ? (
                making ? (
                  <LoaderCircle aria-label="يُجهَّز عنصر الآن" className="size-4 animate-spin" />
                ) : fresh > 0 ? (
                  <span className="rounded-full bg-accent px-1.5 text-xs leading-5 text-on-accent tabular-nums">
                    <span className="sr-only">جديد: </span>
                    {formatNumber(fresh)}
                  </span>
                ) : results > 0 ? (
                  <span className="text-xs font-normal tabular-nums">{formatNumber(results)}</span>
                ) : null
              ) : null}
            </button>
          );
        })}
      </div>
      {tab === "results" ? (
        <div role="tabpanel" id="study-tabpanel-results" aria-labelledby="study-tab-results" className="-mx-4 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain px-4 pb-2">
          {library}
        </div>
      ) : (
        // `relative`: the hidden radio inputs scroll with their labels, not with the page.
        <div role="tabpanel" id="study-tabpanel-create" aria-labelledby="study-tab-create" className="relative -mx-4 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain px-4 pb-2">
          {create}
      <fieldset className="m-0 flex flex-col gap-2 border-0 border-t border-line p-0 pt-5">
        <legend className="float-start mb-1 w-full p-0 text-base leading-7 font-bold">كيف تريد الإجابة في المحادثة؟</legend>
        <div className="clear-both flex flex-wrap gap-2">
          {MODES.map((item) => (
            <label
              key={item.value}
              className={cn(
                "inline-flex min-h-10 cursor-pointer items-center rounded-ctl border px-3 text-sm font-semibold has-focus-visible:outline-2 has-focus-visible:outline-focus",
                item.value === mode ? "border-fg bg-fg text-surface" : "border-line hover:border-fg",
              )}
            >
              <input type="radio" name="study-mode" value={item.value} checked={item.value === mode} onChange={() => onMode(item.value)} className="sr-only" />
              {item.label}
            </label>
          ))}
        </div>
        <p aria-live="polite" className="m-0 text-[13px] leading-5 text-fg-muted">
          {MODES.find((item) => item.value === mode)?.hint}
        </p>
        {mode === "custom" ? (
          <div className="flex flex-col gap-3 pt-2">
            {MODE_SETTINGS.map((setting) => (
              <div key={setting.name} className="ma-field">
                <label htmlFor={`study-${setting.name}`} className="ma-label">
                  {setting.label}
                </label>
                <select
                  id={`study-${setting.name}`}
                  className="ma-select"
                  value={settings[setting.name] ?? ""}
                  onChange={(event) => {
                    const rest = Object.fromEntries(Object.entries(settings).filter(([name]) => name !== setting.name));
                    onSettings(event.target.value ? { ...rest, [setting.name]: event.target.value } : rest);
                  }}
                >
                  <option value="">تلقائي</option>
                  {setting.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        ) : null}
          </fieldset>
        </div>
      )}
    </div>
  );
}
