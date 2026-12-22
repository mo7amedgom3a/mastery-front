import { History } from "lucide-react";

/** Where the summary of a long AI conversation ends: the assistant remembers the messages above it as a summary. */
export function SummarizedMarker({ hint = "يتذكّر المساعد ملخّص الرسائل السابقة، ويعود إلى تفاصيلها عند الحاجة." }: { hint?: string }) {
  return (
    <div role="note" className="flex items-center gap-3 text-xs text-fg-muted">
      <span aria-hidden="true" className="h-px flex-1 bg-line" />
      <span className="flex items-center gap-1.5" title={hint}>
        <History aria-hidden="true" className="size-3.5" />
        تم تلخيص المحادثة السابقة
      </span>
      <span aria-hidden="true" className="h-px flex-1 bg-line" />
    </div>
  );
}
