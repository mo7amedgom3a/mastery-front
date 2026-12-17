"use client";

import type { ReactNode } from "react";

import type { StudyMode } from "@/lib/api/study";
import { cn } from "@/lib/cn";

import { MODE_SETTINGS, MODES } from "../model/copy";

/** In two parts: what to make, and how to answer. Then what was made and what to review. */
export function StudyPanel({
  create,
  library,
  mode,
  settings,
  onMode,
  onSettings,
}: {
  create: ReactNode;
  library: ReactNode;
  mode: StudyMode;
  settings: Record<string, string>;
  onMode: (mode: StudyMode) => void;
  onSettings: (settings: Record<string, string>) => void;
}) {
  return (
    // `relative`: the hidden radio inputs scroll with their labels, not with the page.
    <div className="relative -mx-4 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain px-4 pb-2">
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
      <div className="flex flex-col gap-6 border-t border-line pt-5 empty:hidden">{library}</div>
    </div>
  );
}
