"use client";

import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";

import { cn } from "@/lib/cn";

/**
 * A side panel on wide screens and a bottom sheet on phones, on the native `<dialog>` (focus trap,
 * Escape and the backdrop come with it). Content renders only while open.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      aria-labelledby={titleId}
      className={cn(
        "m-0 mt-auto max-h-[88svh] w-full max-w-none overflow-hidden rounded-t-panel border border-line-strong bg-surface p-0 text-fg backdrop:bg-ink/60",
        "md:ms-auto md:mt-0 md:h-svh md:max-h-svh md:w-[min(30rem,100vw)] md:rounded-none md:rounded-s-panel",
        className,
      )}
    >
      {open ? (
        <div className="flex max-h-[88svh] flex-col md:h-svh md:max-h-svh">
          <div className="flex items-start justify-between gap-3 border-b border-line p-4 md:p-5">
            <h2 id={titleId} className="m-0 text-lg leading-8 font-bold">
              {title}
            </h2>
            <button type="button" onClick={onClose} aria-label="إغلاق" className="ma-btn ma-btn--bare ma-btn--icon size-10 shrink-0">
              <X aria-hidden="true" className="size-5 fill-none" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-5">{children}</div>
          {footer ? <div className="border-t border-line p-4 md:p-5">{footer}</div> : null}
        </div>
      ) : null}
    </dialog>
  );
}
