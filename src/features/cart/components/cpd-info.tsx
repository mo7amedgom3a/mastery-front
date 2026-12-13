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
  useHover,
  useInteractions,
  useRole,
  safePolygon,
} from "@floating-ui/react";
import { Award, Info, ShieldCheck, Sparkles } from "lucide-react";
import { useId, useState } from "react";

/**
 * "What is CPD?" beside the CPD add-on in the cart: opens on hover (desktop) or tap, closes on Escape or a tap
 * outside. It sits inside the add-on's <label>, so the click must not tick the checkbox.
 */
export function CpdInfo() {
  const [open, setOpen] = useState(false);
  const headingId = useId();
  const {
    refs: { setReference, setFloating },
    floatingStyles,
    context,
  } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: "bottom-start",
    middleware: [offset(8), flip({ padding: 12 }), shift({ padding: 12 })],
    whileElementsMounted: autoUpdate,
  });
  const { getReferenceProps, getFloatingProps } = useInteractions([
    useHover(context, { mouseOnly: true, delay: { open: 120, close: 80 }, handleClose: safePolygon() }),
    useClick(context),
    useDismiss(context),
    useRole(context, { role: "dialog" }),
  ]);

  return (
    <>
      <button
        type="button"
        ref={setReference}
        aria-label="ما هي شهادة CPD؟"
        className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-fg-muted transition-colors hover:text-accent focus-visible:text-accent"
        {...getReferenceProps({
          onClick: (event) => {
            // Inside the add-on's <label>: don't let the click reach the checkbox.
            event.preventDefault();
            event.stopPropagation();
          },
        })}
      >
        <Info aria-hidden="true" className="size-4" />
      </button>
      {open ? (
        <FloatingPortal>
          <FloatingFocusManager context={context} modal={false} initialFocus={-1}>
            <div
              ref={setFloating}
              style={floatingStyles}
              aria-labelledby={headingId}
              dir="rtl"
              className="z-50 w-[min(22rem,calc(100vw-1.5rem))] rounded-panel border border-line-strong bg-surface p-4 text-start text-sm leading-6 text-fg shadow-lg"
              {...getFloatingProps()}
            >
              <p id={headingId} className="m-0 mb-1 text-base font-bold">
                ما هي شهادة CPD؟
              </p>
              <p className="m-0 text-fg-muted">
                <bdi>CPD</bdi> (التطوير المهني المستمر) نظام عالمي لتوثيق ساعات التدريب المهني. مع هذه الإضافة تصدر لك شهادة
                <bdi> CPD </bdi>
                رسمية رقمية معتمدة من <bdi>The CPD Standards Office</bdi> باسمك واسم الدورة وعدد ساعات <bdi>CPD</bdi>، مع شهادة
                الإتمام.
              </p>
              <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
                <li className="flex items-start gap-2">
                  <ShieldCheck aria-hidden="true" className="mt-1 size-4 shrink-0 text-accent" />
                  <span>معترف بها لدى جهات التوظيف والهيئات المهنية حول العالم.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Sparkles aria-hidden="true" className="mt-1 size-4 shrink-0 text-accent" />
                  <span>تضيف ساعات معتمدة إلى سجلّك التدريبي وملفك المهني على LinkedIn.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Award aria-hidden="true" className="mt-1 size-4 shrink-0 text-accent" />
                  <span>شهادة رقمية (PDF) تصلك في «شهاداتي» وعلى بريدك عند إصدار شهادتك، ويمكن التحقق منها برقمها.</span>
                </li>
              </ul>
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      ) : null}
    </>
  );
}
