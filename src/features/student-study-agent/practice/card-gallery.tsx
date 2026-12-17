"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { BidiText } from "@/components/content/bidi";
import { Button } from "@/components/ui/button";
import { formatCalendarDate, formatCount, formatNumber } from "@/lib/format";
import type { StudyArtifactDetail, StudyCard } from "@/lib/api/study";

import { artifactKindLabel, CARD_FORMS } from "../model/copy";
import { isDue } from "../model/use-card-session";
import { FlipCard } from "./flip-card";
import { Frame } from "./frame";

const EASE = [0.3, 0.7, 0.2, 1] as const;
/** Where a card lies in the grid, as seen from the middle of the open card. */
type Origin = { x: number; y: number; scale: number };
const NOWHERE: Origin = { x: 0, y: 20, scale: 0.9 };

const lifted = {
  closed: (origin: Origin) => ({ ...origin, opacity: 0.4 }),
  open: { x: 0, y: 0, scale: 1, opacity: 1 },
};
const slid = {
  enter: (by: number) => ({ x: by * -80, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  leave: (by: number) => ({ x: by * 80, opacity: 0 }),
};

/** Every card of a deck laid out. One opens out of its place, turns over, leads to the next, and goes back. */
export function CardGallery({ item, onClose, actions }: { item: StudyArtifactDetail; onClose: () => void; actions: ReactNode }) {
  const tiles = useRef(new Map<string, HTMLButtonElement>());
  const stage = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const [open, setOpen] = useState<{ index: number; by: number } | null>(null);
  /** The card that was just closed: the focus returns to it once the grid can hold it again. */
  const back = useRef<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [origin, setOrigin] = useState(NOWHERE);
  const { cards } = item;
  const card = open ? cards[open.index] : undefined;
  const due = cards.filter(isDue).length;

  const originOf = (id: string): Origin => {
    const [tile, box] = [tiles.current.get(id)?.getBoundingClientRect(), stage.current?.getBoundingClientRect()];
    if (!tile || !box || still) return NOWHERE;
    return { x: tile.x + tile.width / 2 - (box.x + box.width / 2), y: tile.y + tile.height / 2 - (box.y + box.height / 2), scale: tile.width / box.width };
  };
  const show = (index: number) => {
    setOrigin(originOf(cards[index].id));
    setFlipped(false);
    setOpen({ index, by: 0 });
  };
  const move = (by: 1 | -1) => {
    if (!open || !cards[open.index + by]) return;
    setFlipped(false);
    setOpen({ index: open.index + by, by });
  };
  const close = () => {
    if (!card) return;
    const tile = tiles.current.get(card.id);
    tile?.scrollIntoView({ block: "nearest" });
    setOrigin(originOf(card.id));
    back.current = card.id;
    setOpen(null);
  };

  const keys = useRef({ move, close });
  useEffect(() => {
    keys.current = { move, close };
  });
  const isOpen = open !== null;
  useEffect(() => {
    if (isOpen || !back.current) return;
    tiles.current.get(back.current)?.focus({ preventScroll: true });
    back.current = null;
  }, [isOpen]);
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || (event.target instanceof HTMLElement && event.target.closest("input, textarea, select"))) return;
      if (event.key === "Escape") keys.current.close();
      // The next card lies to the left, as in an Arabic book.
      else if (event.key === "ArrowLeft") keys.current.move(1);
      else if (event.key === "ArrowRight") keys.current.move(-1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen]);

  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.36, ease: EASE }}>
      <Frame
        title={item.title}
        kind={artifactKindLabel("flashcards")}
        onClose={onClose}
        wide
        overlay={
          <>
            {/* Always there, so a card's place can be measured before it opens. */}
            <div className="pointer-events-none absolute inset-x-4 top-16 bottom-20 z-20 grid place-items-center">
              <div ref={stage} className="aspect-[4/3] max-h-full w-full max-w-xl max-sm:aspect-[4/5]" />
            </div>
            <AnimatePresence custom={origin}>
              {open && card ? (
                <motion.div key="open" role="dialog" aria-label={`البطاقة ${formatNumber(open.index + 1)} من ${formatNumber(cards.length)}`} className="absolute inset-0 z-30">
                  <motion.button
                    type="button"
                    tabIndex={-1}
                    aria-hidden="true"
                    onClick={close}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 cursor-default border-0 bg-[color-mix(in_srgb,var(--surface)_94%,transparent)] backdrop-blur-sm"
                  />
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-x-4 top-2 z-10 flex min-h-12 items-center justify-between">
                    <span className="text-sm font-semibold tabular-nums">
                      {formatNumber(open.index + 1)} من {formatNumber(cards.length)}
                    </span>
                    <button type="button" aria-label="إغلاق البطاقة" title="إغلاق البطاقة" onClick={close} className="ma-btn ma-btn--soft ma-btn--icon size-11 min-h-11">
                      <X aria-hidden="true" className="size-4" />
                    </button>
                  </motion.div>
                  <div className="pointer-events-none absolute inset-x-4 top-16 bottom-20 grid place-items-center">
                    <motion.div custom={origin} variants={lifted} initial="closed" animate="open" exit="closed" className="pointer-events-auto relative aspect-[4/3] max-h-full w-full max-w-xl max-sm:aspect-[4/5]">
                      <AnimatePresence initial={false} custom={open.by}>
                        <motion.div key={card.id} custom={open.by} variants={slid} initial="enter" animate="center" exit="leave" transition={{ duration: 0.26, ease: EASE }} className="absolute inset-0">
                          <FlipCard card={card} topic={card.topic ?? ""} citations={item.citations} flipped={flipped} onFlip={() => setFlipped(!flipped)} focus />
                        </motion.div>
                      </AnimatePresence>
                    </motion.div>
                  </div>
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-x-4 bottom-3 z-10 flex items-center justify-center gap-2">
                    <button type="button" aria-label="البطاقة السابقة" disabled={open.index === 0} onClick={() => move(-1)} className="ma-btn ma-btn--soft ma-btn--icon size-12 min-h-12">
                      <ChevronRight aria-hidden="true" className="size-5" />
                    </button>
                    <Button variant="secondary" onClick={() => setFlipped(!flipped)} className="min-w-36">
                      {flipped ? "أظهر السؤال" : "اقلب البطاقة"}
                    </Button>
                    <button type="button" aria-label="البطاقة التالية" disabled={open.index === cards.length - 1} onClick={() => move(1)} className="ma-btn ma-btn--soft ma-btn--icon size-12 min-h-12">
                      <ChevronLeft aria-hidden="true" className="size-5" />
                    </button>
                  </motion.div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </>
        }
      >
        <div inert={isOpen} className="flex flex-wrap items-center justify-between gap-3">
          <p className="m-0 text-sm leading-6">
            <span className="text-base font-bold">{formatCount(cards.length, CARD_FORMS)}</span>
            <span className="text-fg-muted">{due > 0 ? `، منها ${formatNumber(due)} للمراجعة اليوم` : "، ولا توجد مراجعة مستحقة اليوم"}</span>
          </p>
          {actions}
        </div>
        <ul inert={isOpen} aria-label="بطاقات المجموعة" className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(10.5rem,100%),1fr))] gap-3 p-0 max-sm:grid-cols-2">
          {cards.map((entry, index) => (
            <motion.li key={entry.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE, delay: Math.min(index * 0.03, 0.4) }}>
              <button
                ref={(element) => {
                  if (element) tiles.current.set(entry.id, element);
                  else tiles.current.delete(entry.id);
                }}
                type="button"
                aria-haspopup="dialog"
                onClick={() => show(index)}
                className="flex aspect-[4/3] size-full min-h-32 cursor-pointer flex-col justify-between gap-2 overflow-hidden rounded-panel border border-line bg-surface p-3.5 text-start font-[inherit] text-fg transition-[translate,border-color,box-shadow] duration-200 hover:-translate-y-1 hover:border-fg hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0"
              >
                <BidiText text={entry.front} className="line-clamp-4 text-sm leading-6 font-semibold" />
                <span className="text-xs leading-5 text-fg-muted">{stateOf(entry)}</span>
              </button>
            </motion.li>
          ))}
        </ul>
      </Frame>
    </MotionConfig>
  );
}

const stateOf = (card: StudyCard) => (!card.due_date ? "جديدة" : isDue(card) ? "للمراجعة اليوم" : `تعود ${formatCalendarDate(card.due_date)}`);
