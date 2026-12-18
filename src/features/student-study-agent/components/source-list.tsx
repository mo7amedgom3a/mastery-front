"use client";

import { useState } from "react";

import { BidiText } from "@/components/content/bidi";
import type { StudyCitation } from "@/lib/api/study";
import { formatNumber } from "@/lib/format";

import { citedAt } from "../model/copy";
import { CitationPopover } from "./citation-popover";

/** More than this and the rest wait behind a button. */
const SHOWN = 4;

/** Where it was said, as a numbered list: each opens the lesson, the minute and a short excerpt, or the student's file and its page. */
export function SourceList({ citations, label }: { citations: readonly StudyCitation[]; label: string }) {
  const [all, setAll] = useState(false);
  if (citations.length === 0) return null;
  // One more than fits is shown: a button to see a single source would take the same room.
  const shown = all || citations.length <= SHOWN + 1 ? citations : citations.slice(0, SHOWN);
  return (
    <div className="flex flex-col items-start gap-1">
      <ul aria-label={label} className="m-0 grid w-full list-none grid-cols-[repeat(auto-fill,minmax(min(15rem,100%),1fr))] gap-x-3 p-0">
        {shown.map((citation) => {
          const at = citedAt(citation.start_s);
          return (
            <li key={citation.number} className="min-w-0">
              <CitationPopover
                citation={citation}
                label={`المصدر ${formatNumber(citation.number)}: ${citation.lesson_name}`}
                className="flex min-h-9 w-full cursor-pointer items-baseline gap-2 rounded-ctl border-0 bg-transparent px-2 py-1.5 text-start font-[inherit] text-[13px] leading-5 text-fg hover:bg-(--fill-soft)"
              >
                <span className="min-w-4 shrink-0 text-fg-muted tabular-nums">{formatNumber(citation.number)}</span>
                <BidiText text={citation.lesson_name} className="min-w-0 underline decoration-(--fill-soft-active) underline-offset-4" />
                {citation.file_id && citation.page ? (
                  <span className="shrink-0 text-fg-muted tabular-nums">ص {formatNumber(citation.page)}</span>
                ) : at ? (
                  <bdi dir="ltr" className="shrink-0 text-fg-muted tabular-nums">
                    {at}
                  </bdi>
                ) : null}
              </CitationPopover>
            </li>
          );
        })}
      </ul>
      {shown.length < citations.length ? (
        <button type="button" onClick={() => setAll(true)} className="min-h-9 cursor-pointer rounded-ctl border-0 bg-transparent px-2 font-[inherit] text-[13px] font-semibold text-fg hover:bg-(--fill-soft)">
          كل المصادر ({formatNumber(citations.length)})
        </button>
      ) : null}
    </div>
  );
}
