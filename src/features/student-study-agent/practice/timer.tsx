"use client";

import { Clock } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";
import { formatClock } from "@/lib/format";

/** Time left in an exam. The server's clock decides; this one only shows it, and says when it reaches zero. */
export function Timer({ endsAt, onEnd }: { endsAt: number; onEnd: () => void }) {
  const [left, setLeft] = useState<number | null>(null);
  const ended = useRef(false);

  useEffect(() => {
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds > 0 || ended.current) return;
      ended.current = true;
      onEnd();
    };
    tick();
    const interval = window.setInterval(tick, 500);
    return () => window.clearInterval(interval);
  }, [endsAt, onEnd]);

  if (left === null) return null;
  return (
    <p className={cn("m-0 flex shrink-0 items-center gap-1.5 px-2 text-sm font-bold tabular-nums", left <= 60 && "text-danger")}>
      <Clock aria-hidden="true" className="size-4" />
      <span role="timer" aria-label="الوقت المتبقي">
        <bdi dir="ltr">{formatClock(left) ?? "0:00"}</bdi>
      </span>
      <span aria-live="polite" className="sr-only">
        {left <= 60 ? "بقيت دقيقة واحدة أو أقل." : left <= 300 ? "بقيت خمس دقائق أو أقل." : ""}
      </span>
    </p>
  );
}
