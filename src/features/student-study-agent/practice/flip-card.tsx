"use client";

import { RotateCw } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef } from "react";

import { BidiText } from "@/components/content/bidi";
import type { StudyCard, StudyCitation } from "@/lib/api/study";
import { cn } from "@/lib/cn";

import { SourceList } from "../components/source-list";

const FACE = "absolute inset-0 flex flex-col overflow-y-auto overscroll-contain rounded-panel border border-line-strong bg-surface text-fg shadow-lg [backface-visibility:hidden]";

/** A card with the question on one side and the answer on the other. Pressing it turns it over. */
export function FlipCard({
  card,
  topic,
  citations,
  flipped,
  onFlip,
  focus = false,
}: {
  card: StudyCard;
  topic: string;
  citations: readonly StudyCitation[];
  flipped: boolean;
  onFlip: () => void;
  /** Move the keyboard focus to the question when it appears. */
  focus?: boolean;
}) {
  const front = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const turned = useRef(false);
  useEffect(() => {
    // The side that turns away can no longer hold the focus.
    if (flipped) back.current?.focus({ preventScroll: true });
    else if (turned.current || focus) front.current?.focus({ preventScroll: true });
    turned.current = flipped;
  }, [flipped, focus]);
  const label = topic ? (
    <span className="text-[13px] leading-5 text-fg-muted">
      <BidiText text={topic} />
    </span>
  ) : null;

  return (
    <div className="size-full [perspective:1600px]">
      <motion.div initial={false} animate={{ rotateY: flipped ? 180 : 0 }} transition={{ duration: 0.5, ease: [0.3, 0.7, 0.2, 1] }} className="relative size-full [transform-style:preserve-3d]">
        <button ref={front} type="button" inert={flipped} onClick={onFlip} className={cn(FACE, "cursor-pointer items-center p-6 text-center font-[inherit]")}>
          {label}
          <span className="m-auto py-4">
            <BidiText text={card.front} className="block text-xl leading-9 font-bold" />
          </span>
          <span className="flex items-center gap-1.5 text-[13px] leading-5 text-fg-muted">
            <RotateCw aria-hidden="true" className="size-3.5" />
            تذكّر الإجابة، ثم اضغط لقلب البطاقة
          </span>
        </button>
        <div
          ref={back}
          tabIndex={-1}
          role="group"
          aria-label="الإجابة"
          inert={!flipped}
          onClick={(event) => {
            // The sources on this side have their own buttons, and text may be being selected.
            if ((event.target as HTMLElement).closest("button, a") || window.getSelection()?.toString()) return;
            onFlip();
          }}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget || (event.key !== " " && event.key !== "Enter")) return;
            event.preventDefault();
            onFlip();
          }}
          className={cn(FACE, "cursor-pointer gap-4 bg-[color-mix(in_srgb,var(--text)_4%,var(--surface))] p-6 outline-none [transform:rotateY(180deg)] focus-visible:outline-2 focus-visible:outline-focus")}
        >
          <span className="text-center text-[13px] leading-5 text-fg-muted">
            <BidiText text={card.front} />
          </span>
          <BidiText text={card.back} className="my-auto block text-start text-lg leading-9" />
          <SourceList citations={citations.filter((citation) => card.sources.includes(citation.number))} label="مصادر البطاقة" />
        </div>
      </motion.div>
    </div>
  );
}
