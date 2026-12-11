"use client";

import { clsx as cn } from "clsx";
import { Check } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, type KeyboardEvent } from "react";

import { formatTimeOfDay } from "@/lib/format";

import { consecutiveRun } from "../model/availability";
import type { SlotVM } from "../model/types";

function range(start: Date, end: Date): string {
  return `${formatTimeOfDay(start)} – ${formatTimeOfDay(end)}`;
}

/**
 * One day of the expert's free slots as a simple list of time buttons. Tapping a time starts the
 * booking there; the sessions it spans (when several back-to-back sessions are chosen) are
 * highlighted together. The arrow keys move between times.
 */
export function SessionRail({
  slots,
  startId,
  count,
  onSelect,
  label,
}: {
  /** The day's free slots, sorted by start. */
  slots: readonly SlotVM[];
  startId: string | null;
  /** Back-to-back sessions in the booking. */
  count: number;
  onSelect: (slotId: string) => void;
  label: string;
}) {
  const reduceMotion = Boolean(useReducedMotion());
  const listRef = useRef<HTMLDivElement>(null);

  const run = startId ? consecutiveRun(slots, startId, count) : null;
  const runIds = new Set(run?.map((slot) => slot.id));

  // Keep the picked time in view when it moves (or on open, the first free time).
  useEffect(() => {
    const target = startId ?? slots[0]?.id;
    const box = listRef.current;
    const node = box?.querySelector<HTMLElement>(`[data-slot="${target}"]`);
    if (!node || !box) return;
    const top = node.offsetTop - box.offsetTop - 8;
    if (top < box.scrollTop || top + node.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTo({ top, behavior: reduceMotion ? "auto" : "smooth" });
    }
  }, [startId, slots, reduceMotion]);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const moves: Record<string, number> = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: slots.length - 1 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    const next = slots[Math.max(0, Math.min(slots.length - 1, moves[event.key]))];
    onSelect(next.id);
    listRef.current?.querySelector<HTMLElement>(`[data-slot="${next.id}"]`)?.focus();
  };

  return (
    <div
      ref={listRef}
      role="group"
      aria-label={label}
      className="flex max-h-[22rem] flex-col gap-2 overflow-y-auto overscroll-contain p-0.5"
    >
      {slots.map((slot, index) => {
        const start = new Date(slot.start);
        const end = new Date(slot.end);
        const fits = consecutiveRun(slots, slot.id, count) !== null;
        const isStart = slot.id === startId;
        const inRun = runIds.has(slot.id);
        return (
          <button
            key={slot.id}
            type="button"
            data-slot={slot.id}
            aria-pressed={isStart}
            aria-label={`${range(start, end)}${fits || count === 1 ? "" : `، لا يتّسع لـ${count} جلسات متتالية`}`}
            onClick={() => onSelect(slot.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              "flex min-h-12 w-full shrink-0 cursor-pointer items-center justify-between gap-2 rounded-xl border px-4 text-sm font-bold tabular-nums outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-focus",
              inRun
                ? "border-accent bg-accent text-on-accent"
                : "border-line-strong bg-surface text-fg hover:border-accent hover:bg-surface-alt",
              !fits && !inRun && "opacity-60",
            )}
          >
            <span>{range(start, end)}</span>
            {isStart ? <Check aria-hidden="true" className="size-4 shrink-0" strokeWidth={3} /> : null}
          </button>
        );
      })}
    </div>
  );
}

/** "جلسة" / "جلستان" / "3 جلسات". */
export function sessionsWord(count: number): string {
  return count === 1 ? "جلسة" : count === 2 ? "جلستان" : `${count} جلسات`;
}

/**
 * How many back-to-back sessions, as a segmented control whose highlight slides between choices
 * (the Slot Picker's length switch). Choices longer than the day allows are disabled.
 */
export function SessionCountToggle({
  max,
  available,
  value,
  onChange,
  layoutId,
}: {
  /** Most sessions one booking may hold. */
  max: number;
  /** Most back-to-back sessions free anywhere on the chosen day. */
  available: number;
  value: number;
  onChange: (count: number) => void;
  layoutId: string;
}) {
  const reduceMotion = Boolean(useReducedMotion());
  const spring = reduceMotion ? { duration: 0 } : { type: "spring" as const, duration: 0.35, bounce: 0 };
  return (
    <div role="group" aria-label="عدد الجلسات المتتالية" className="flex rounded-full bg-surface-alt p-0.5">
      {Array.from({ length: max }, (_, index) => index + 1).map((count) => (
        <button
          key={count}
          type="button"
          aria-pressed={count === value}
          disabled={count > available}
          onClick={() => onChange(count)}
          title={count > available ? "لا يتّسع هذا اليوم لهذا العدد من الجلسات المتتالية" : undefined}
          className={cn(
            "relative z-10 h-9 min-w-16 flex-1 shrink-0 rounded-full px-2 text-xs font-bold tabular-nums outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-40",
            count === value ? "text-fg" : "text-fg-muted hover:text-fg",
          )}
        >
          {count === value ? (
            <motion.span layoutId={layoutId} transition={spring} className="absolute inset-0 -z-10 rounded-full border border-line bg-surface" />
          ) : null}
          {sessionsWord(count)}
        </button>
      ))}
    </div>
  );
}
