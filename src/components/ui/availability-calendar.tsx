"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { cn } from "@/lib/cn";

/** What one day of the month shows. */
export type CalendarDay = {
  /** A short line under the number, e.g. how many slots are free. */
  note?: string;
  /** Cannot be picked: drawn hatched and struck through, like a sold-out night. */
  unavailable?: boolean;
  /** Can be picked but reads quieter, e.g. a day that has passed. */
  muted?: boolean;
  /** A filled dot in the corner, e.g. the day holds bookings. */
  mark?: boolean;
  /** Read after the date by screen readers, e.g. "3 مواعيد متاحة". */
  description?: string;
};

const WEEKDAYS = ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
/** Height of one week row, in px. */
const ROW = 52;
const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const HATCH = "repeating-linear-gradient(135deg, currentColor 0 1px, transparent 1px 5px)";
const monthFormatter = new Intl.DateTimeFormat("ar-u-nu-latn", { month: "long", year: "numeric" });
const dayFormatter = new Intl.DateTimeFormat("ar-u-nu-latn", { weekday: "long", day: "numeric", month: "long" });

/** Local calendar-day key, e.g. "2026-12-10". */
export function calendarDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** The first day of `date`'s month, at local midnight. */
export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

const monthIndex = (date: Date) => date.getFullYear() * 12 + date.getMonth();

/**
 * A month of days in the Kokonut UI Stay Picker style: round day cells with a short note under the
 * number, hatched days that cannot be picked, a selection that slides from day to day, and months
 * that slide in from the side they come from. Arabic and right to left, on the site's tokens.
 *
 * Keyboard: the arrow keys move between days (and across months), Enter or Space picks.
 */
export function AvailabilityCalendar({
  month,
  onMonthChange,
  selected,
  onSelect,
  dayInfo,
  minMonth,
  maxMonth,
  label = "التقويم",
  footer,
  className,
}: {
  /** Any date in the month shown. */
  month: Date;
  onMonthChange: (month: Date) => void;
  /** The picked day, as `calendarDayKey`. */
  selected: string | null;
  onSelect: (key: string, date: Date) => void;
  dayInfo?: (key: string, date: Date) => CalendarDay;
  /** Earliest and latest months that can be reached. */
  minMonth?: Date;
  maxMonth?: Date;
  label?: string;
  /** Under the grid, e.g. a legend. */
  footer?: ReactNode;
  className?: string;
}) {
  const reduceMotion = Boolean(useReducedMotion());
  const scope = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [direction, setDirection] = useState(1);
  const [todayKey] = useState(() => calendarDayKey(new Date()));

  const first = startOfMonth(month);
  const year = first.getFullYear();
  const monthNumber = first.getMonth();
  const daysIn = new Date(year, monthNumber + 1, 0).getDate();
  const lead = first.getDay();
  const rows = Math.ceil((lead + daysIn) / 7);
  const days = Array.from({ length: daysIn }, (_, index) => new Date(year, monthNumber, index + 1));
  const infos = days.map((date) => dayInfo?.(calendarDayKey(date), date) ?? {});
  const canGoBack = !minMonth || monthIndex(first) > monthIndex(minMonth);
  const canGoForward = !maxMonth || monthIndex(first) < monthIndex(maxMonth);
  const monthKey = `${year}-${monthNumber}`;

  // The one day Tab lands on: the picked day when it is in this month, else the first pickable day.
  const keys = days.map(calendarDayKey);
  const tabKey =
    selected && keys.includes(selected) ? selected : (keys.find((_, index) => !infos[index].unavailable) ?? keys[0]);

  const spring = reduceMotion ? { duration: 0 } : { type: "spring" as const, duration: 0.35, bounce: 0 };
  const fade = { duration: reduceMotion ? 0 : 0.18, ease: EASE_OUT };
  // Right to left: the next month comes in from the left.
  const shift = (distance: number) => -distance * direction;

  const go = (delta: number) => {
    setDirection(delta);
    onMonthChange(new Date(year, monthNumber + delta, 1));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, date: Date) => {
    const steps: Record<string, number> = { ArrowLeft: 1, ArrowRight: -1, ArrowUp: -7, ArrowDown: 7 };
    if (!(event.key in steps)) return;
    event.preventDefault();
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + steps[event.key]);
    const focus = () => rootRef.current?.querySelector<HTMLElement>(`[data-day="${calendarDayKey(next)}"]`)?.focus();
    if (next.getMonth() !== monthNumber) {
      const delta = monthIndex(next) - monthIndex(first);
      if ((delta < 0 && !canGoBack) || (delta > 0 && !canGoForward)) return;
      go(delta);
      requestAnimationFrame(focus);
    } else {
      focus();
    }
  };

  return (
    <div ref={rootRef} dir="rtl" className={cn("w-full select-none", className)} role="group" aria-label={label}>
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="relative h-6 flex-1 overflow-hidden">
          <AnimatePresence initial={false} mode="popLayout">
            <motion.p
              key={monthKey}
              aria-live="polite"
              className="m-0 text-base font-bold"
              initial={{ opacity: 0, x: shift(12) }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: shift(-12) }}
              transition={fade}
            >
              {monthFormatter.format(first)}
            </motion.p>
          </AnimatePresence>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => go(-1)}
            disabled={!canGoBack}
            aria-label="الشهر السابق"
            className="ma-btn ma-btn--bare ma-btn--icon size-9 min-h-9 rounded-full disabled:opacity-30"
          >
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => go(1)}
            disabled={!canGoForward}
            aria-label="الشهر التالي"
            className="ma-btn ma-btn--bare ma-btn--icon size-9 min-h-9 rounded-full disabled:opacity-30"
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>

      <div aria-hidden="true" className="mt-3 grid grid-cols-7 text-center text-[11px] text-fg-muted">
        {WEEKDAYS.map((weekday) => (
          <span key={weekday}>{weekday}</span>
        ))}
      </div>

      <div className="relative mt-1 overflow-hidden" style={{ height: rows * ROW }}>
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div
            key={monthKey}
            className="grid grid-cols-7"
            initial={{ opacity: 0, x: shift(16) }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: shift(-16) }}
            transition={fade}
          >
            {days.map((date, index) => {
              const key = keys[index];
              const info = infos[index];
              const isSelected = key === selected;
              const isToday = key === todayKey;
              return (
                <button
                  key={key}
                  type="button"
                  data-day={key}
                  aria-pressed={isSelected}
                  aria-disabled={info.unavailable || undefined}
                  aria-label={`${dayFormatter.format(date)}${isToday ? "، اليوم" : ""}${info.description ? `، ${info.description}` : ""}`}
                  tabIndex={key === tabKey ? 0 : -1}
                  onClick={() => {
                    if (!info.unavailable) onSelect(key, date);
                  }}
                  onKeyDown={(event) => onKeyDown(event, date)}
                  className={cn("group relative flex items-center justify-center outline-none", info.unavailable && "cursor-not-allowed")}
                  style={{ height: ROW, gridColumnStart: index === 0 ? lead + 1 : undefined }}
                >
                  <span
                    className={cn(
                      "relative flex size-11 flex-col items-center justify-center rounded-full leading-none transition-colors duration-150",
                      "group-focus-visible:ring-2 group-focus-visible:ring-focus",
                      !isSelected && !info.unavailable && "group-hover:bg-surface-alt",
                      isToday && !isSelected && "ring-1 ring-inset ring-line-strong",
                    )}
                  >
                    {isSelected ? (
                      <motion.span layoutId={`${scope}-selected`} transition={spring} className="absolute inset-0 rounded-full bg-accent" />
                    ) : null}
                    {info.unavailable ? (
                      <span aria-hidden="true" className="absolute inset-1 rounded-full text-line" style={{ backgroundImage: HATCH }} />
                    ) : null}
                    <span
                      className={cn(
                        "relative text-[13px] tabular-nums",
                        isSelected
                          ? "font-bold text-on-accent"
                          : info.unavailable
                            ? "font-medium text-fg-muted line-through decoration-line-strong"
                            : info.muted
                              ? "font-medium text-fg-muted"
                              : "font-bold text-fg",
                      )}
                    >
                      {date.getDate()}
                    </span>
                    {info.note && !info.unavailable ? (
                      <span className={cn("relative mt-1 text-[10px] tabular-nums", isSelected ? "text-on-accent" : "text-fg-muted")}>
                        {info.note}
                      </span>
                    ) : null}
                    {info.mark ? (
                      <span
                        aria-hidden="true"
                        className={cn("absolute end-1 top-1 size-1.5 rounded-full", isSelected ? "bg-on-accent" : "bg-accent")}
                      />
                    ) : null}
                  </span>
                </button>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
      {footer}
    </div>
  );
}
