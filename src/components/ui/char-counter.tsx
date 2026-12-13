import { clsx as cn } from "clsx";

type CharCounterProps = {
  id?: string;
  length: number;
  max: number;
  /** Shown before typing starts, so the minimum is known up front (BUG-083). */
  min?: number;
  className?: string;
};

/** «0 / 1000» under a textarea, with the minimum stated until it is met (BUG-007, BUG-083). */
export function CharCounter({ id, length, max, min, className }: CharCounterProps) {
  const short = min !== undefined && length < min;
  const near = length >= max * 0.9;
  return (
    <p id={id} className={cn("ma-help m-0 flex items-center justify-between gap-3", className)} aria-live="polite">
      <span>{min !== undefined ? (short ? `الحد الأدنى ${min} أحرف` : "") : ""}</span>
      <span dir="ltr" className={cn("tabular-nums", near && "font-bold text-fg")}>
        {length.toLocaleString("en")} / {max.toLocaleString("en")}
      </span>
    </p>
  );
}
