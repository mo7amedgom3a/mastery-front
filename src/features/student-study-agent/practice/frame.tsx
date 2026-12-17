import { ArrowRight } from "lucide-react";
import type { ReactNode, Ref } from "react";

import { BidiText } from "@/components/content/bidi";
import { cn } from "@/lib/cn";

/** A quiz, an exam or a deck in place of the chat: its name, its content, and its buttons always in view. */
export function Frame({
  title,
  kind,
  aside,
  footer,
  bodyRef,
  wide = false,
  overlay,
  onClose,
  children,
}: {
  title: string;
  kind: string;
  aside?: ReactNode;
  footer?: ReactNode;
  bodyRef?: Ref<HTMLDivElement>;
  /** A grid of cards rather than a column of text. */
  wide?: boolean;
  /** Over the content, under the header. */
  overlay?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby="study-item-title" className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-panel border border-line bg-surface">
      <header className="flex items-center gap-1 border-b border-line p-2">
        <button
          type="button"
          aria-label="العودة إلى المحادثة"
          title="العودة إلى المحادثة"
          onClick={onClose}
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-ctl border-0 bg-transparent text-fg hover:bg-(--fill-soft)"
        >
          <ArrowRight aria-hidden="true" className="size-4" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 id="study-item-title" className="m-0 line-clamp-2 text-sm leading-6 font-bold">
            <BidiText text={title} />
          </h2>
          <p className="m-0 text-xs leading-5 text-fg-muted">{kind}</p>
        </div>
        {aside}
      </header>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div ref={bodyRef} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 md:p-6">
          <div className={cn("mx-auto flex w-full flex-col gap-5", wide ? "max-w-5xl" : "max-w-2xl")}>{children}</div>
        </div>
        {overlay}
      </div>
      {footer ? <footer className="border-t border-line p-3">{footer}</footer> : null}
    </section>
  );
}
