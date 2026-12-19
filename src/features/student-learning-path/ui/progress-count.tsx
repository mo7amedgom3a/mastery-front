import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/cn";

/** Progress as words and a thin bar («٣ من ٩ خطوات»), never an empty ring. */
export function ProgressCount({ done, total, className, bar = true }: { done: number; total: number; className?: string; bar?: boolean }) {
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <span className="text-sm">
        <strong className="font-bold">{formatNumber(done)}</strong> من {formatNumber(total)} خطوات
      </span>
      {bar ? (
        <span
          role="progressbar"
          aria-label="تقدّمك في المسار"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="block h-1.5 w-full overflow-hidden rounded-full bg-surface-alt"
        >
          <span className="block h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${percent}%` }} />
        </span>
      ) : null}
    </div>
  );
}
