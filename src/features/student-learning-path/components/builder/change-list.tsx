import { ArrowLeft, Minus, MoveHorizontal, Plus, Replace } from "lucide-react";

import type { LearningPathChange } from "@/lib/api/learning-paths";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

import { money } from "../../ui/price-line";

const CHANGE_TEXT: Record<LearningPathChange["change"], string> = {
  added: "إضافة",
  removed: "حذف",
  swapped: "استبدال",
  moved: "نقل",
  included: "اعتماد",
  excluded: "إلغاء اعتماد",
};

function Icon({ change }: { change: LearningPathChange["change"] }) {
  const className = "size-4 shrink-0 fill-none";
  if (change === "added" || change === "included") return <Plus aria-hidden="true" className={cn(className, "text-green")} />;
  if (change === "removed" || change === "excluded") return <Minus aria-hidden="true" className={cn(className, "text-coral")} />;
  if (change === "swapped") return <Replace aria-hidden="true" className={cn(className, "text-accent")} />;
  return <MoveHorizontal aria-hidden="true" className={cn(className, "text-accent")} />;
}

/** What an edit changes (or would change), and the total before → after. */
export function ChangeList({ changes, before, after, currency }: { changes: readonly LearningPathChange[]; before: number; after: number; currency: string }) {
  return (
    <div className="flex flex-col gap-2">
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
        {changes.map((item, index) => (
          <li key={`${item.step_id}-${index}`} className="flex items-start gap-2 leading-6">
            <Icon change={item.change} />
            <span>
              <strong>{CHANGE_TEXT[item.change]}</strong>{" "}
              {item.change === "swapped" && item.from_title ? (
                <>
                  «{item.from_title}» <ArrowLeft aria-label="بـ" className="inline size-3.5" /> «{item.title}»
                </>
              ) : (
                <>«{item.title}»</>
              )}
              <span className="text-fg-muted">
                {" "}
                · المرحلة {formatNumber(item.phase)}
                {item.change === "moved" && item.from_phase ? ` (من المرحلة ${formatNumber(item.from_phase)})` : ""}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {before !== after ? (
        <p className="m-0 text-sm">
          الإجمالي: <s className="text-fg-muted">{money(before, currency)}</s> ← <strong>{money(after, currency)}</strong>
        </p>
      ) : null}
    </div>
  );
}
