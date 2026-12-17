"use client";

import { autoUpdate, flip, FloatingFocusManager, FloatingPortal, offset, shift, size, useClick, useDismiss, useFloating, useInteractions, useRole } from "@floating-ui/react";
import { History, Trash2 } from "lucide-react";
import { useState } from "react";

import { BidiText } from "@/components/content/bidi";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { StudyConversation } from "@/lib/api/study";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";

/** Earlier conversations, from the chat's own header. */
export function HistoryMenu({
  conversations,
  currentId,
  onOpen,
  onDelete,
}: {
  /** Undefined while they load. */
  conversations: StudyConversation[] | undefined;
  currentId: string | null;
  onOpen: (id: string) => void;
  onDelete: (id: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const {
    refs: { setReference, setFloating },
    floatingStyles,
    context,
  } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: "bottom-end",
    middleware: [
      offset(6),
      flip({ padding: 12 }),
      shift({ padding: 12 }),
      size({ padding: 12, apply: ({ availableHeight, elements }) => void (elements.floating.style.maxHeight = `${Math.min(availableHeight, 448)}px`) }),
    ],
    whileElementsMounted: autoUpdate,
  });
  const { getReferenceProps, getFloatingProps } = useInteractions([useClick(context), useDismiss(context), useRole(context, { role: "dialog" })]);
  return (
    <>
      <button type="button" ref={setReference} aria-label="محادثاتك السابقة" title="محادثاتك السابقة" className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0" {...getReferenceProps()}>
        <History aria-hidden="true" className="size-5" />
      </button>
      {open ? (
        <FloatingPortal>
          <FloatingFocusManager context={context} modal={false}>
            <div
              ref={setFloating}
              style={floatingStyles}
              aria-label="محادثاتك السابقة"
              dir="rtl"
              className="z-50 flex w-[min(22rem,calc(100vw-1.5rem))] flex-col overflow-y-auto overscroll-contain rounded-panel border border-line bg-surface p-2 text-fg shadow-lg outline-none"
              {...getFloatingProps()}
            >
              {!conversations ? (
                <Skeleton className="h-24" />
              ) : conversations.length === 0 ? (
                <p className="m-0 p-3 text-sm leading-6 text-fg-muted">تظهر محادثاتك هنا بعد أول سؤال.</p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                  {conversations.map((item) => (
                    <ConversationRow
                      key={item.conversation_id}
                      item={item}
                      current={item.conversation_id === currentId}
                      onOpen={(id) => {
                        setOpen(false);
                        onOpen(id);
                      }}
                      onDelete={onDelete}
                    />
                  ))}
                </ul>
              )}
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      ) : null}
    </>
  );
}

function ConversationRow({ item, current, onOpen, onDelete }: { item: StudyConversation; current: boolean; onOpen: (id: string) => void; onDelete: (id: string) => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const [state, setState] = useState<"idle" | "deleting" | "failed">("idle");
  const title = item.title || "محادثة بلا عنوان";

  if (asking) {
    return (
      <li className="flex flex-col gap-2 rounded-ctl bg-(--fill-soft) p-3 text-sm">
        <p className="m-0">
          حذف «<BidiText text={title} />»؟
        </p>
        {state === "failed" ? (
          <p role="alert" className="m-0 text-danger">
            تعذّر حذف المحادثة.
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={state === "deleting"}
            onClick={() => {
              setState("deleting");
              onDelete(item.conversation_id).catch(() => setState("failed"));
            }}
          >
            حذف
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
            إلغاء
          </Button>
        </div>
      </li>
    );
  }
  return (
    <li className={cn("flex items-center rounded-ctl", current ? "bg-(--fill-soft)" : "hover:bg-(--fill-soft)")}>
      <button
        type="button"
        onClick={() => onOpen(item.conversation_id)}
        aria-current={current ? "true" : undefined}
        className="flex min-h-11 min-w-0 flex-1 cursor-pointer flex-col items-start justify-center border-0 bg-transparent px-3 py-1.5 text-start font-[inherit] text-fg"
      >
        <BidiText text={title} className="line-clamp-2 w-full text-sm leading-6 font-medium" />
        <span className="text-[13px] text-fg-muted">{formatDate(item.last_message_at ?? item.created_at)}</span>
      </button>
      <button
        type="button"
        onClick={() => {
          setState("idle");
          setAsking(true);
        }}
        aria-label={`حذف المحادثة: ${title}`}
        className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0"
      >
        <Trash2 aria-hidden="true" className="size-4 text-fg-muted" />
      </button>
    </li>
  );
}
