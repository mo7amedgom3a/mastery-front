"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/cn";

/** What marks the selected item inside a row: tabs, toggle chips or navigation links. */
const SELECTED = '[aria-selected="true"], [aria-pressed="true"], [aria-current]:not([aria-current="false"])';
/** Room an arrow takes at each edge; a selected item under it counts as out of view. */
const EDGE = 48;
/** Share of the visible row one press moves, so the last item seen stays on screen. */
const PAGE = 0.7;

/**
 * Arrows for a row that scrolls sideways (tabs, chips, steps). Wrap the scrolling element, which must
 * be the only child: `<ScrollArrows><ul className="flex overflow-x-auto">…</ul></ScrollArrows>`.
 * An arrow and a fade show only on a side with more to see, so a row that fits looks untouched. The
 * selected item is brought into view when it changes. Margins, borders, backgrounds and `sticky` go on
 * the wrapper (`className`), so the arrows sit at the row's real edges.
 *
 * The arrows are for pointers: keyboard users move through the items, which scrolls the row by itself.
 */
export function ScrollArrows({ className, children }: { className?: string; children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ start: false, end: false });

  useEffect(() => {
    const row = rootRef.current?.firstElementChild;
    if (!(row instanceof HTMLElement)) return;

    const measure = () => {
      // Some rows stack or wrap from a breakpoint up, and stop scrolling there.
      const scrolls = getComputedStyle(row).overflowX !== "visible";
      const max = scrolls ? row.scrollWidth - row.clientWidth : 0;
      // RTL scrollLeft runs 0 → -max; the distance from the start is what matters.
      const fromStart = Math.abs(row.scrollLeft);
      const next = { start: max > 4 && fromStart > 4, end: fromStart < max - 4 };
      setMore((current) => (current.start === next.start && current.end === next.end ? current : next));
    };

    let selected: Element | null = null;
    const reveal = (behavior: ScrollBehavior) => {
      const item = row.querySelector(SELECTED);
      if (item === selected) return;
      selected = item;
      if (!item || row.scrollWidth <= row.clientWidth) return;
      const rowBox = row.getBoundingClientRect();
      const box = item.getBoundingClientRect();
      if (box.left >= rowBox.left + EDGE && box.right <= rowBox.right - EDGE) return;
      // The row only: scrollIntoView would also move the page.
      row.scrollBy({ left: box.left + box.width / 2 - (rowBox.left + rowBox.width / 2), behavior });
    };

    reveal("auto");
    measure();
    row.addEventListener("scroll", measure, { passive: true });
    const resize = new ResizeObserver(measure);
    resize.observe(row);
    const mutation = new MutationObserver(() => {
      reveal(scrollBehavior());
      measure();
    });
    mutation.observe(row, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-selected", "aria-pressed", "aria-current"],
    });
    // The web font changes the items' widths after the first measure.
    void document.fonts?.ready.then(measure);
    return () => {
      row.removeEventListener("scroll", measure);
      resize.disconnect();
      mutation.disconnect();
    };
  }, []);

  const move = useCallback((towards: 1 | -1) => {
    const row = rootRef.current?.firstElementChild;
    if (!row) return;
    const direction = getComputedStyle(row).direction === "rtl" ? -1 : 1;
    row.scrollBy({ left: towards * direction * row.clientWidth * PAGE, behavior: scrollBehavior() });
  }, []);

  return (
    <div
      ref={rootRef}
      data-more-start={more.start ? "" : undefined}
      data-more-end={more.end ? "" : undefined}
      className={cn("scroll-arrows", className)}
    >
      {children}
      <Arrow side="start" shown={more.start} onClick={() => move(-1)} />
      <Arrow side="end" shown={more.end} onClick={() => move(1)} />
    </div>
  );
}

function scrollBehavior(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

function Arrow({ side, shown, onClick }: { side: "start" | "end"; shown: boolean; onClick: () => void }) {
  // Chevrons point outward: left/right in LTR, mirrored in RTL.
  const Icon = side === "start" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      tabIndex={-1}
      hidden={!shown}
      aria-label={side === "start" ? "العناصر السابقة" : "المزيد من العناصر"}
      onClick={onClick}
      className={cn("scroll-arrows__btn", side === "start" ? "start-0" : "end-0")}
    >
      <span className="scroll-arrows__disc">
        <Icon aria-hidden="true" className="size-4 fill-none rtl:-scale-x-100" strokeWidth={2.25} />
      </span>
    </button>
  );
}
