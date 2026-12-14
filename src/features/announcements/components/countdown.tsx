"use client";

import { useEffect, useState } from "react";

import { formatCount, type ArabicCountForms } from "@/lib/format";

function parts(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    d: Math.floor(total / 86_400),
    h: Math.floor((total % 86_400) / 3600),
    m: Math.floor((total % 3600) / 60),
    s: total % 60,
  };
}

const UNITS: [keyof ReturnType<typeof parts>, ArabicCountForms][] = [
  ["d", { one: "يوم", two: "يومان", few: "أيام", many: "يوماً" }],
  ["h", { one: "ساعة", two: "ساعتان", few: "ساعات", many: "ساعة" }],
  ["m", { one: "دقيقة", two: "دقيقتان", few: "دقائق", many: "دقيقة" }],
  ["s", { one: "ثانية", two: "ثانيتان", few: "ثوانٍ", many: "ثانية" }],
];

/** "27 يوماً و10 ساعات و5 دقائق و16 ثانية" (zero units left out; 1 → "يوم", 2 → "يومان"). */
export function formatRemaining(ms: number): string {
  const values = parts(ms);
  return UNITS.filter(([unit]) => values[unit] > 0)
    .map(([unit, forms]) => formatCount(values[unit], forms))
    .join(" و");
}

/**
 * "ينتهي خلال 27 يوماً و10 ساعات و5 دقائق و16 ثانية". Rendered empty on the server and filled after mount (no hydration mismatch);
 * calls `onEnd` once the time is up so the bar can drop the item.
 */
export function Countdown({ to, onEnd }: { to: string; onEnd?: () => void }) {
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    const end = new Date(to.endsWith("Z") || /[+-]\d\d:\d\d$/.test(to) ? to : `${to}Z`).getTime();
    const tick = () => {
      const remaining = end - Date.now();
      setLeft(remaining);
      if (remaining <= 0) onEnd?.();
      return remaining;
    };
    if (tick() <= 0) return;
    const id = setInterval(() => {
      if (tick() <= 0) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [to, onEnd]);

  if (left === null || left <= 0) {
    return <span className="ma-announce__countdown" aria-hidden="true" />;
  }
  const remaining = formatRemaining(left);
  return (
    <span className="ma-announce__countdown" role="timer" aria-label={`ينتهي خلال ${remaining}`}>
      <span aria-hidden="true">{remaining}</span>
    </span>
  );
}
