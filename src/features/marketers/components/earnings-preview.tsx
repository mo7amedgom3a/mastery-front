import { Link2, MousePointerClick, ShoppingBag, Wallet } from "lucide-react";

// Illustrative figures for the preview only; the caption says so.
const ROWS = [
  { icon: MousePointerClick, label: "نقرات على رابطك", value: "1,284" },
  { icon: ShoppingBag, label: "مبيعات مكتملة", value: "37" },
  { icon: Wallet, label: "عمولتك هذا الشهر", value: "2,960 ر.س" },
] as const;

/** A drawn preview of the marketer dashboard, so the page shows what the marketer gets (BUG-022). */
export function EarningsPreview() {
  return (
    <figure className="m-0 flex w-full flex-col gap-3">
      <div aria-hidden="true" className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-5 md:p-6">
        <div className="flex items-center justify-between gap-3">
          <span className="font-bold">لوحة المسوّق</span>
          <span className="ma-tag ma-tag--soft">هذا الشهر</span>
        </div>
        <div className="flex items-center gap-2 rounded-ctl bg-(--fill-soft) px-3 py-2.5 text-sm">
          <Link2 className="size-4 shrink-0 fill-none text-accent" />
          <span dir="ltr" className="truncate">emasteryacademy.com/?ref=you</span>
        </div>
        <ul className="m-0 flex list-none flex-col p-0">
          {ROWS.map(({ icon: Icon, label, value }) => (
            <li key={label} className="flex items-center justify-between gap-3 border-t border-line py-3">
              <span className="inline-flex items-center gap-2 text-sm text-fg-muted">
                <Icon className="size-4 fill-none" />
                {label}
              </span>
              <span className="text-lg font-bold tabular-nums">{value}</span>
            </li>
          ))}
        </ul>
      </div>
      <figcaption className="text-xs text-fg-muted">معاينة توضيحية للوحة المسوّق بأرقام افتراضية.</figcaption>
    </figure>
  );
}
