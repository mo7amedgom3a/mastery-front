import { BidiText } from "@/components/content/bidi";
import type { StudyCitation } from "@/lib/api/study";
import { formatClock, formatNumber } from "@/lib/format";

import { CitationPopover } from "./citation-popover";

/** Where it was said: each opens the lesson, the minute and a short excerpt. */
export function SourceChips({ citations, label }: { citations: readonly StudyCitation[]; label: string }) {
  if (citations.length === 0) return null;
  return (
    <ul aria-label={label} className="m-0 flex list-none flex-wrap gap-2 p-0">
      {citations.map((citation) => {
        const at = citation.start_s === null ? null : (formatClock(citation.start_s) ?? "0:00");
        return (
          <li key={citation.number} className="max-w-full">
            <CitationPopover
              citation={citation}
              label={`المصدر ${formatNumber(citation.number)}: ${citation.lesson_name}`}
              className="flex min-h-9 max-w-full cursor-pointer items-center gap-2 rounded-ctl border-0 bg-(--fill-soft) px-2.5 py-1 font-[inherit] text-xs text-fg hover:bg-(--fill-soft-active)"
            >
              <span className="font-bold tabular-nums">{formatNumber(citation.number)}</span>
              <BidiText text={citation.lesson_name} className="max-w-56 truncate" />
              {at ? (
                <bdi dir="ltr" className="text-fg-muted tabular-nums">
                  {at}
                </bdi>
              ) : null}
            </CitationPopover>
          </li>
        );
      })}
    </ul>
  );
}
