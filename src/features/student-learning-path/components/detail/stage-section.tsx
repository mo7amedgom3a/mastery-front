"use client";

import { ChevronDown } from "lucide-react";
import { Fragment, useId, useState } from "react";

import { cn } from "@/lib/cn";
import { formatCalendarDate, formatCount, formatNumber } from "@/lib/format";

import { isDone, STEP_FORMS, type Stage } from "../../model/path";
import { PHASE_UI_STATUS } from "../../model/status";
import { money } from "../../ui/price-line";
import { InsertSlot, StepRow, type StepHandlers } from "./step-row";

/** One stage: a header that folds (phones), then its steps as a timeline. */
export function StageSection({
  stage,
  currency,
  handlers,
  running,
  defaultOpen,
}: {
  stage: Stage;
  currency: string;
  handlers: StepHandlers;
  running: boolean;
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  const counted = stage.steps.filter((step) => step.included);
  const done = counted.filter(isDone).length;
  const showInsert = handlers.editing && handlers.onInsert;

  return (
    <section id={`lp-stage-${stage.phase}`} aria-labelledby={`${panelId}-title`} className={cn("scroll-mt-[calc(var(--header-h)+1rem)] rounded-panel border bg-surface", stage.status === "current" ? "border-accent/60" : "border-line")}>
      <h3 id={`${panelId}-title`} className="m-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className="flex w-full cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 p-4 text-start"
        >
          <span className="text-base font-bold">المرحلة {formatNumber(stage.phase)}</span>
          <span className={cn("rounded-full px-2 py-0.5 text-xs", stage.status === "current" ? "bg-accent text-on-accent" : stage.status === "done" ? "bg-green/15" : "border border-line text-fg-muted")}>
            {PHASE_UI_STATUS[stage.status]}
          </span>
          <span className="text-xs text-fg-muted">
            {running ? `${formatNumber(done)} من ${formatCount(counted.length, STEP_FORMS)}` : formatCount(counted.length, STEP_FORMS)}
            {stage.starts_on ? ` · ${formatCalendarDate(stage.starts_on)}` : ""}
            {stage.offer_total > 0 ? <> · {money(stage.offer_total, currency)}</> : null}
          </span>
          <ChevronDown aria-hidden="true" className={cn("ms-auto size-4 text-fg-muted transition-transform", open && "rotate-180")} />
        </button>
      </h3>
      {open ? (
        <ol id={panelId} className="m-0 list-none px-4 pt-1 pb-2">
          {showInsert ? <InsertSlot disabled={handlers.busy} onClick={() => handlers.onInsert?.(stage.phase, null)} label="أضف في بداية المرحلة" /> : null}
          {stage.steps.map((step, index) => (
            <Fragment key={step.step_id}>
              <StepRow step={step} currency={currency} handlers={handlers} showDates={running && stage.status === "current"} last={index === stage.steps.length - 1 && !showInsert} />
              {showInsert ? <InsertSlot disabled={handlers.busy} onClick={() => handlers.onInsert?.(stage.phase, step)} /> : null}
            </Fragment>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
