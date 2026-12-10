"use client";

import { clsx as cn } from "clsx";
import { Check } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { formatTimeOfDay } from "@/lib/format";

import { consecutiveRun } from "../model/availability";
import type { SlotVM } from "../model/types";

/** Height of one minute on the rail, in px (an hour is 48px). */
const PX = 0.8;
const HATCH = "repeating-linear-gradient(135deg, currentColor 0 1px, transparent 1px 6px)";

const minuteOfDay = (date: Date) => date.getHours() * 60 + date.getMinutes();

function range(start: Date, end: Date): string {
  return `${formatTimeOfDay(start)} – ${formatTimeOfDay(end)}`;
}

/**
 * One day of the expert's free slots on a time rail, in the Kokonut UI Slot Picker style: hour
 * lines, the hours the expert is not free hatched, each free slot as a dashed gap, and the booking
 * as one block that slides to the start you pick and spans as many sessions as you chose.
 *
 * Hovering a free slot previews the block there; the arrow keys move between slots.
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
  const railRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [ghost, setGhost] = useState<string | null>(null);

  const placed = slots.map((slot) => {
    const start = new Date(slot.start);
    const end = new Date(slot.end);
    const from = minuteOfDay(start);
    return { slot, start, end, from, to: from + Math.round((end.getTime() - start.getTime()) / 60_000) };
  });
  const from = placed.length ? Math.floor(Math.min(...placed.map((item) => item.from)) / 60) * 60 : 0;
  const to = placed.length ? Math.ceil(Math.max(...placed.map((item) => item.to)) / 60) * 60 : 60;
  const hours: number[] = [];
  for (let minute = from; minute <= to; minute += 60) hours.push(minute);

  const run = startId ? consecutiveRun(slots, startId, count) : null;
  const runIds = new Set(run?.map((slot) => slot.id));
  const block = run
    ? { top: minuteOfDay(new Date(run[0].start)) - from, start: new Date(run[0].start), end: new Date(run.at(-1)!.end) }
    : null;
  const ghostRun = ghost && ghost !== startId ? consecutiveRun(slots, ghost, count) : null;
  const spring = reduceMotion ? { duration: 0 } : { type: "spring" as const, duration: 0.35, bounce: 0 };

  // Keep the booking in view when it moves (or on open, to the first free slot).
  useEffect(() => {
    const target = startId ?? slots[0]?.id;
    if (!target) return;
    const node = railRef.current?.querySelector<HTMLElement>(`[data-slot="${target}"]`);
    const box = scrollRef.current;
    if (!node || !box) return;
    const top = node.offsetTop - 16;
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
    railRef.current?.querySelector<HTMLElement>(`[data-slot="${next.id}"]`)?.focus();
  };

  return (
    <div ref={scrollRef} className="max-h-[22rem] overflow-y-auto overscroll-contain rounded-panel border border-line p-2 pt-3">
      <div className="flex gap-2" style={{ height: (to - from) * PX }}>
        <div aria-hidden="true" className="relative w-14 shrink-0">
          {hours.map((minute) => (
            <span
              key={minute}
              className="absolute end-0 -translate-y-1/2 whitespace-nowrap text-[10px] tabular-nums text-fg-muted"
              style={{ top: (minute - from) * PX }}
            >
              {formatTimeOfDay(new Date(2000, 0, 1, Math.floor(minute / 60) % 24, 0))}
            </span>
          ))}
        </div>
        <div
          ref={railRef}
          role="group"
          aria-label={label}
          onPointerLeave={() => setGhost(null)}
          className="relative flex-1 rounded-lg text-line"
          style={{ backgroundImage: HATCH }}
        >
          {hours.map((minute) => (
            <span key={minute} aria-hidden="true" className="absolute inset-x-0 border-t border-line" style={{ top: (minute - from) * PX }} />
          ))}

          {placed.map(({ slot, start, end, from: slotFrom, to: slotTo }, index) => {
            const fits = consecutiveRun(slots, slot.id, count) !== null;
            const inRun = runIds.has(slot.id);
            return (
              <button
                key={slot.id}
                type="button"
                data-slot={slot.id}
                aria-pressed={slot.id === startId}
                aria-label={`${range(start, end)}${fits || count === 1 ? "" : `، لا يتّسع لـ${count} جلسات متتالية`}`}
                onClick={() => onSelect(slot.id)}
                onPointerEnter={(event) => event.pointerType === "mouse" && setGhost(slot.id)}
                onKeyDown={(event) => onKeyDown(event, index)}
                className={cn(
                  "absolute inset-x-0 overflow-hidden rounded-lg border border-dashed px-2 text-start outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-focus",
                  inRun ? "border-transparent" : "border-line-strong bg-surface text-fg hover:bg-surface-alt",
                  !fits && !inRun && "opacity-60",
                )}
                style={{ top: (slotFrom - from) * PX + 1, height: (slotTo - slotFrom) * PX - 2 }}
              >
                <span className="absolute start-2 top-1 text-[11px] font-medium leading-4 tabular-nums">{range(start, end)}</span>
              </button>
            );
          })}

          {ghostRun ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 rounded-lg border-2 border-dashed border-accent"
              style={{
                top: (minuteOfDay(new Date(ghostRun[0].start)) - from) * PX,
                height: ((Date.parse(ghostRun.at(-1)!.end) - Date.parse(ghostRun[0].start)) / 60_000) * PX,
              }}
            />
          ) : null}

          {block ? (
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0"
              initial={false}
              animate={{ y: block.top * PX, height: ((block.end.getTime() - block.start.getTime()) / 60_000) * PX }}
              transition={spring}
            >
              <div className="flex h-full items-start gap-1 overflow-hidden rounded-lg bg-accent px-2 py-1 text-[11px] font-bold leading-4 tabular-nums text-on-accent">
                <Check aria-hidden="true" className="mt-0.5 size-3 shrink-0" strokeWidth={3} />
                <span className="truncate">{range(block.start, block.end)}</span>
              </div>
            </motion.div>
          ) : null}
        </div>
      </div>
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
