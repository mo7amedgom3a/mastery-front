"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

import { loadGsap, requestRefresh } from "./gsap";

/** Where the pile is on: phones too; only very short screens (a phone on its side) keep the plain list. */
const STACK_MEDIA = "(min-height: 560px)";

/**
 * Stacked-scroll cards (ported from the Sales Academy site). Each direct child of the ref is a sticky
 * item a little lower than the previous one, so the pile shows every card's top edge. As later cards
 * slide over, an item's card (its first child) shrinks a step per card and dims through `--stack-dim`
 * (GSAP scrub), so the newest card reads as the front one. `deps` re-runs it when the items change
 * (a week tab switch).
 *
 * Very short screens and reduced motion keep a plain list. On phones the pile steps less (10px), and a
 * card taller than the screen sticks by its foot, so it scrolls through before the next one covers it.
 */
export function useStackScroll<T extends HTMLElement>(deps: unknown[] = [], { shrink = 0.04, offset = 24 }: { shrink?: number; offset?: number } = {}) {
  const ref = useRef<T>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const node = ref.current;
    // A hidden tab panel has no layout to pin against.
    if (!node || reduce || node.closest("[hidden]")) return;
    let cancelled = false;
    let cleanup = () => {};

    void loadGsap()
      .then(({ gsap }) => {
        if (cancelled) return;
        const mm = gsap.matchMedia();
        mm.add(STACK_MEDIA, () => {
          const items = Array.from(node.children).filter((child): child is HTMLElement => child instanceof HTMLElement);
          const last = items[items.length - 1];
          if (items.length < 2 || !last) return;

          const place = () => {
            const step = window.matchMedia("(min-width: 900px)").matches ? 18 : 10;
            const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 72;
            let changed = false;
            items.forEach((item, index) => {
              const wanted = header + offset + index * step;
              const fit = window.innerHeight - item.offsetHeight - 16;
              const top = `${Math.round(Math.min(wanted, fit))}px`;
              if (item.style.top !== top) {
                item.style.top = top;
                changed = true;
              }
            });
            return changed;
          };
          place();
          let frame = 0;
          const observer = new ResizeObserver(() => {
            window.cancelAnimationFrame(frame);
            frame = window.requestAnimationFrame(() => {
              if (place()) requestRefresh();
            });
          });
          items.forEach((item) => observer.observe(item));

          items.slice(0, -1).forEach((item, index) => {
            const card = (item.firstElementChild ?? item) as HTMLElement;
            const behind = items.length - 1 - index;
            gsap.fromTo(
              card,
              { scale: 1, "--stack-dim": 0 },
              {
                scale: 1 - shrink * behind,
                "--stack-dim": Math.min(1, 0.4 * behind),
                ease: "none",
                transformOrigin: "center top",
                scrollTrigger: {
                  trigger: items[index + 1],
                  start: "top bottom",
                  endTrigger: last,
                  end: () => `top ${parseFloat(getComputedStyle(last).top) || 0}px`,
                  scrub: true,
                  invalidateOnRefresh: true,
                },
              },
            );
          });

          const raf = window.requestAnimationFrame(requestRefresh);
          return () => {
            window.cancelAnimationFrame(raf);
            window.cancelAnimationFrame(frame);
            observer.disconnect();
            items.forEach((item) => item.style.removeProperty("top"));
          };
        });
        cleanup = () => mm.revert();
      })
      .catch(() => {
        // The plain list stays; the pile is progressive enhancement.
      });

    return () => {
      cancelled = true;
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `deps` is the caller's change key.
  }, [reduce, shrink, offset, ...deps]);

  return ref;
}
