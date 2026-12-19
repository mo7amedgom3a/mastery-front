"use client";

import { useEffect, useState } from "react";

const UNITS = [
  { key: "days", label: "يوم", ms: 86_400_000 },
  { key: "hours", label: "ساعة", ms: 3_600_000 },
  { key: "minutes", label: "دقيقة", ms: 60_000 },
  { key: "seconds", label: "ثانية", ms: 1000 },
] as const;

function split(left: number): number[] {
  let rest = Math.max(0, left);
  return UNITS.map((unit) => {
    const value = Math.floor(rest / unit.ms);
    rest -= value * unit.ms;
    return value;
  });
}

/**
 * Days · hours · minutes · seconds until the first session. It renders empty cells on the server and
 * fills them after mount (no hydration mismatch); the date itself is printed beside it, so nothing is
 * lost without JavaScript. Hidden once the programme has started.
 */
export function Countdown({ target }: { target: string }) {
  const end = Date.parse(target);
  const [values, setValues] = useState<number[] | null>(null);

  useEffect(() => {
    if (!Number.isFinite(end)) return;
    const tick = () => setValues(split(end - Date.now()));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [end]);

  if (!Number.isFinite(end) || (values && values.every((value) => value === 0))) return null;

  return (
    <div role="timer" aria-label="الوقت المتبقي على انطلاق البرنامج" className="flex flex-wrap gap-2" dir="rtl">
      {UNITS.map((unit, index) => (
        <div key={unit.key} className="mc-countdown__cell">
          <span dir="ltr" className="text-2xl font-bold tabular-nums lg:text-3xl" aria-hidden={values === null}>
            {values ? String(values[index]).padStart(2, "0") : "--"}
          </span>
          <span className="text-xs text-fg-muted">{unit.label}</span>
        </div>
      ))}
    </div>
  );
}
