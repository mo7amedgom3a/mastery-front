"use client";

import {
  autoUpdate,
  flip,
  FloatingFocusManager,
  FloatingPortal,
  offset,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
} from "@floating-ui/react";
import { Clock, LockKeyhole } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { BidiText } from "@/components/content/bidi";
import type { StudyCitation } from "@/lib/api/study";
import { formatClock } from "@/lib/format";

/** A source button; it opens the lesson, its place in the course, the minute and a short excerpt. */
export function CitationPopover({ citation, className, children, label }: { citation: StudyCitation; className: string; children: ReactNode; label: string }) {
  const [open, setOpen] = useState(false);
  const headingId = useId();
  const {
    refs: { setReference, setFloating },
    floatingStyles,
    context,
  } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: "top",
    middleware: [offset(8), flip({ padding: 12 }), shift({ padding: 12 })],
    whileElementsMounted: autoUpdate,
  });
  const { getReferenceProps, getFloatingProps } = useInteractions([useClick(context), useDismiss(context), useRole(context, { role: "dialog" })]);
  const at = formatClock(citation.start_s) ?? (citation.start_s === null ? null : "0:00");

  return (
    <>
      <button type="button" ref={setReference} aria-label={label} className={className} {...getReferenceProps()}>
        {children}
      </button>
      {open ? (
        <FloatingPortal>
          <FloatingFocusManager context={context} modal={false} initialFocus={-1}>
            <div
              ref={setFloating}
              style={floatingStyles}
              aria-labelledby={headingId}
              dir="rtl"
              className="z-50 flex w-[min(24rem,calc(100vw-1.5rem))] flex-col gap-2 rounded-panel border border-line-strong bg-surface p-4 text-start text-sm leading-6 text-fg shadow-lg"
              {...getFloatingProps()}
            >
              <p id={headingId} className="m-0 text-base font-bold">
                <BidiText text={citation.lesson_name} />
              </p>
              <p className="m-0 text-fg-muted">
                <BidiText text={citation.course_title} />
                {citation.unit_name ? (
                  <>
                    {" · "}
                    <BidiText text={citation.unit_name} />
                  </>
                ) : null}
              </p>
              {citation.locked ? (
                <p className="m-0 flex items-center gap-2 text-fg-muted">
                  <LockKeyhole aria-hidden="true" className="size-4 shrink-0" />
                  لم يعد هذا الدرس متاحًا في حسابك.
                </p>
              ) : (
                <>
                  {citation.excerpt ? (
                    <blockquote className="m-0 max-h-48 overflow-y-auto rounded-ctl bg-(--fill-soft) p-3 leading-7">
                      <BidiText text={citation.excerpt} />
                    </blockquote>
                  ) : null}
                  {at ? (
                    <p className="m-0 flex items-center gap-2 text-fg-muted">
                      <Clock aria-hidden="true" className="size-4 shrink-0 text-accent" />
                      في الدرس عند <bdi dir="ltr" className="font-semibold text-fg tabular-nums">{at}</bdi>
                    </p>
                  ) : null}
                </>
              )}
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      ) : null}
    </>
  );
}
