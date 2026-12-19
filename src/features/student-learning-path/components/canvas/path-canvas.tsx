"use client";

import "@xyflow/react/dist/base.css";

import { getViewportForBounds, ReactFlow, ReactFlowProvider, useReactFlow, ViewportPortal } from "@xyflow/react";
import { Check, Maximize, Minus, Plus, Replace, Trash2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import type { LearningPath } from "@/lib/api/learning-paths";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

import { STEP_KIND_LABELS } from "../../model/labels";
import { isDone, needsBuying, type Stage } from "../../model/path";
import { PHASE_UI_STATUS } from "../../model/status";
import { money } from "../../ui/price-line";
import { StepLegend, StepTypeIcon } from "../../ui/step-type-icon";
import { canRemove, canSwap, type StepHandlers } from "../detail/step-row";
import { layoutPath, type PathDrawing } from "./layout";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 1.6;
/** Below this the cards cannot be read: open on the first stage instead of the whole path. */
const READABLE = 0.6;

/**
 * The path as a map: stages as frames, steps as cards linked in order (filled up to where the student
 * is). A card opens its details; in the builder it also swaps, removes or adds after itself.
 * Falls back to the list when the layout cannot run.
 */
export function PathCanvas({ path, stages, handlers, onFallback }: { path: LearningPath; stages: readonly Stage[]; handlers: StepHandlers; onFallback: () => void }) {
  const [drawing, setDrawing] = useState<PathDrawing | null>(null);
  const fallback = useRef(onFallback);
  useLayoutEffect(() => {
    fallback.current = onFallback;
  });

  useEffect(() => {
    let live = true;
    layoutPath(stages, isDone)
      .then((result) => {
        if (live) setDrawing(result);
      })
      .catch(() => {
        if (live) fallback.current();
      });
    return () => {
      live = false;
    };
  }, [stages]);

  return (
    <div className="flex flex-col gap-2">
      <StepLegend kinds={path.steps.map((step) => step.kind)} />
      <div className="relative h-[70svh] min-h-[26rem] overflow-hidden rounded-panel border border-line bg-surface-alt/40" dir="ltr">
        {drawing ? (
          <ReactFlowProvider>
            <Flow drawing={drawing} handlers={handlers} currency={path.currency_code} />
          </ReactFlowProvider>
        ) : (
          <p className="m-0 grid h-full place-items-center text-sm text-fg-muted">نرسم خريطة مسارك…</p>
        )}
      </div>
    </div>
  );
}

function Flow({ drawing, handlers, currency }: { drawing: PathDrawing; handlers: StepHandlers; currency: string }) {
  const flow = useReactFlow();
  const frame = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  const fit = (readable = false) => {
    const box = frame.current;
    if (!box) return;
    const whole = getViewportForBounds({ x: 0, y: 0, width: drawing.width, height: drawing.height }, box.clientWidth, box.clientHeight, MIN_ZOOM, 1, 0.08);
    // The first view: the start of the path (top right) at a size that reads.
    const view = readable && whole.zoom < READABLE ? { zoom: READABLE, x: box.clientWidth - 16 - drawing.width * READABLE, y: 16 } : whole;
    void flow.setViewport(view, { duration: ready ? 200 : 0 });
  };

  return (
    <div ref={frame} className="size-full">
      <ReactFlow
        onInit={() => {
          fit(true);
          setReady(true);
        }}
        className={cn("[&_[class*=attribution]]:bg-transparent! [&_[class*=attribution]_a]:text-fg-muted!", !ready && "opacity-0")}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        elementsSelectable={false}
        zoomOnDoubleClick={false}
        panOnScroll
        attributionPosition="bottom-right"
      >
        <ViewportPortal>
          {drawing.stages.map(({ stage, x, y, width, height }) => (
            <div
              key={stage.phase}
              dir="rtl"
              className={cn("absolute rounded-panel border-2 bg-surface/70", stage.status === "current" ? "border-accent/70" : "border-line")}
              style={{ left: x, top: y, width, height }}
            >
              <span className="absolute top-2.5 right-4 flex items-center gap-2 text-sm font-bold">
                المرحلة {formatNumber(stage.phase)}
                <span className={cn("rounded-full px-2 text-xs font-normal", stage.status === "current" ? "bg-accent text-on-accent" : "text-fg-muted")}>{PHASE_UI_STATUS[stage.status]}</span>
              </span>
            </div>
          ))}
          <svg aria-hidden="true" className="pointer-events-none absolute top-0 left-0 overflow-visible" width={1} height={1}>
            {drawing.links.map((link) => (
              <path key={link.id} d={link.path} className={cn("fill-none", link.filled ? "stroke-accent" : "stroke-[color-mix(in_srgb,var(--text)_30%,transparent)]")} strokeWidth={link.filled ? 3 : 1.5} strokeDasharray={link.filled ? undefined : "5 5"} />
            ))}
          </svg>
          {drawing.steps.map(({ step, x, y, width, height }) => {
            const done = isDone(step);
            return (
              <div
                key={step.step_id}
                dir="rtl"
                className={cn(
                  "nopan group absolute flex flex-col justify-center gap-1 rounded-panel border bg-surface px-3 py-2 shadow-sm",
                  done ? "border-accent" : "border-line",
                  !step.included && "opacity-55",
                )}
                style={{ left: x, top: y, width, height }}
              >
                <button
                  type="button"
                  onClick={() => handlers.onDetails(step)}
                  className="nopan flex cursor-pointer items-center gap-2 text-start"
                  aria-label={`${step.title}: عرض التفاصيل`}
                >
                  <span className="relative">
                    <StepTypeIcon kind={step.kind} labelled={false} className={cn("size-7", done && "bg-accent text-on-accent")} />
                    {done ? <Check aria-hidden="true" className="absolute -end-1 -bottom-1 size-3.5 rounded-full bg-green p-0.5 text-on-accent" /> : null}
                  </span>
                  <span className={cn("line-clamp-2 min-w-0 flex-1 text-[13px] leading-5 font-bold", !step.included && "line-through")}>{step.title}</span>
                </button>
                <span className="flex items-center justify-between gap-2 text-[11px] text-fg-muted">
                  <span>
                    {STEP_KIND_LABELS[step.kind] ?? step.kind}
                    {step.owned ? " · مملوكة" : needsBuying(step) && step.list_price ? <> · {money(step.list_price, currency)}</> : null}
                  </span>
                  {handlers.editing ? (
                    <span className="flex gap-0.5 opacity-70 group-focus-within:opacity-100 group-hover:opacity-100">
                      {canSwap(step) && handlers.onSwap ? (
                        <NodeAction label="استبدال" onClick={() => handlers.onSwap?.(step)} disabled={handlers.busy}>
                          <Replace aria-hidden="true" className="size-3.5 fill-none" />
                        </NodeAction>
                      ) : null}
                      {canRemove(step) && handlers.onRemove ? (
                        <NodeAction label="حذف" onClick={() => handlers.onRemove?.(step)} disabled={handlers.busy}>
                          <Trash2 aria-hidden="true" className="size-3.5 fill-none" />
                        </NodeAction>
                      ) : null}
                      {handlers.onInsert ? (
                        <NodeAction label="أضف بعدها" onClick={() => handlers.onInsert?.(step.phase, step)} disabled={handlers.busy}>
                          <Plus aria-hidden="true" className="size-3.5" />
                        </NodeAction>
                      ) : null}
                    </span>
                  ) : null}
                </span>
              </div>
            );
          })}
        </ViewportPortal>
        <div role="group" aria-label="حجم الخريطة" className="absolute bottom-3 left-3 z-10 flex rounded-ctl border border-line bg-surface shadow-sm">
          <Control label="تكبير" onClick={() => void flow.zoomTo(flow.getZoom() * 1.3, { duration: 150 })}>
            <Plus aria-hidden="true" className="size-4" />
          </Control>
          <Control label="تصغير" onClick={() => void flow.zoomTo(flow.getZoom() / 1.3, { duration: 150 })}>
            <Minus aria-hidden="true" className="size-4" />
          </Control>
          <Control label="إظهار المسار كاملًا" onClick={() => fit()}>
            <Maximize aria-hidden="true" className="size-4" />
          </Control>
        </div>
      </ReactFlow>
    </div>
  );
}

function NodeAction({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="nopan grid size-6 cursor-pointer place-items-center rounded-full hover:bg-(--fill-soft) hover:text-fg disabled:opacity-40">
      {children}
    </button>
  );
}

function Control({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid size-11 cursor-pointer place-items-center rounded-ctl border-0 bg-transparent text-fg hover:bg-(--fill-soft)">
      {children}
    </button>
  );
}
