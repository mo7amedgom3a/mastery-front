"use client";

import {
  autoUpdate,
  flip,
  FloatingFocusManager,
  FloatingPortal,
  offset,
  safePolygon,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useHover,
  useInteractions,
  useRole,
} from "@floating-ui/react";
import { Clock, FileText, LockKeyhole } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { BidiText } from "@/components/content/bidi";
import type { StudyCitation } from "@/lib/api/study";

import { formatNumber } from "@/lib/format";

import { citedAt } from "../model/copy";

/** A source button; pointing at it or pressing it opens the lesson, its place in the course, the minute and a short excerpt; for the student's own file, its page. */
export function CitationPopover({ citation, className, children, label }: { citation: StudyCitation; className: string; children: ReactNode; label: string }) {
  const [open, setOpen] = useState(false);
  /** Opened by pressing: only then does the keyboard focus move in, and back out. */
  const [pressed, setPressed] = useState(false);
  const headingId = useId();
  const {
    refs: { setReference, setFloating },
    floatingStyles,
    context,
  } = useFloating({
    open,
    onOpenChange: (next, _event, reason) => {
      setOpen(next);
      setPressed(next && reason !== "hover");
    },
    placement: "top",
    middleware: [offset(8), flip({ padding: 12 }), shift({ padding: 12 })],
    whileElementsMounted: autoUpdate,
  });
  const { getReferenceProps, getFloatingProps } = useInteractions([
    useHover(context, { mouseOnly: true, delay: { open: 150, close: 100 }, handleClose: safePolygon() }),
    useClick(context),
    useDismiss(context), useRole(context, { role: "dialog" }),
  ]);
  const at = citedAt(citation.start_s);
  const file = Boolean(citation.file_id);

  return (
    <>
      <button type="button" ref={setReference} aria-label={label} className={className} {...getReferenceProps()}>
        {children}
      </button>
      {open ? (
        <FloatingPortal>
          <FloatingFocusManager context={context} modal={false} initialFocus={-1} disabled={!pressed}>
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
                {/* A file's course is only a guess, so it is not shown. */}
                {file ? "من ملفاتك" : <BidiText text={citation.course_title} />}
                {!file && citation.unit_name ? (
                  <>
                    {" · "}
                    <BidiText text={citation.unit_name} />
                  </>
                ) : null}
              </p>
              {citation.locked ? (
                <p className="m-0 flex items-center gap-2 text-fg-muted">
                  <LockKeyhole aria-hidden="true" className="size-4 shrink-0" />
                  {file ? "حذفت هذا الملف، فلم يعد متاحًا." : "لم يعد هذا الدرس متاحًا في حسابك."}
                </p>
              ) : (
                <>
                  {citation.excerpt ? (
                    <blockquote className="m-0 max-h-48 overflow-y-auto rounded-ctl bg-(--fill-soft) p-3 leading-7">
                      <BidiText text={citation.excerpt} />
                    </blockquote>
                  ) : null}
                  {file && citation.page ? (
                    <p className="m-0 flex items-center gap-2 text-fg-muted">
                      <FileText aria-hidden="true" className="size-4 shrink-0" />
                      في الملف صفحة <span className="font-semibold text-fg tabular-nums">{formatNumber(citation.page)}</span>
                    </p>
                  ) : null}
                  {citation.start_s !== null ? (
                    <p className="m-0 flex items-center gap-2 text-fg-muted">
                      <Clock aria-hidden="true" className="size-4 shrink-0" />
                      {at ? (
                        <>
                          في الدرس عند <bdi dir="ltr" className="font-semibold text-fg tabular-nums">{at}</bdi>
                        </>
                      ) : (
                        "من بداية الدرس"
                      )}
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
