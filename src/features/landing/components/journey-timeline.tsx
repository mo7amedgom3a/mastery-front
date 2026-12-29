"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";

import { loadGsapCore } from "@/components/motion/gsap";

/**
 * Plays the «نقطة» journey timeline once, when it first comes into view: the step circles pop in
 * order while the connector after each one draws towards the next step (sideways; down from lg
 * unless the list is `horizontal` at every width). The server-rendered list is the final state, so crawlers and reduced motion get it
 * complete; GSAP only animates *from* hidden values.
 */
export function JourneyTimeline({ className, horizontal = false, children }: { className?: string; horizontal?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLOListElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const node = ref.current;
    if (!node || reduce) return;
    let revert = () => {};
    let cancelled = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        void loadGsapCore().then((gsap) => {
          if (cancelled) return;
          const vertical = !horizontal && window.matchMedia("(min-width: 1200px)").matches;
          const ctx = gsap.context(() => {
            const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
            const steps = gsap.utils.toArray<HTMLElement>("[data-tl-step]");
            steps.forEach((step, index) => {
              const at = index * 0.22;
              tl.from(step.querySelector("[data-tl-dot]"), { scale: 0, duration: 0.4, ease: "back.out(2.6)" }, at);
              tl.from(step.querySelector("[data-tl-text]"), { autoAlpha: 0, y: 10, duration: 0.45 }, at + 0.05);
              const line = step.querySelector("[data-tl-line]");
              if (line) {
                tl.from(
                  line,
                  vertical
                    ? { scaleY: 0, transformOrigin: "50% 0%", duration: 0.3, ease: "none" }
                    : { scaleX: 0, transformOrigin: "100% 50%", duration: 0.3, ease: "none" },
                  at + 0.15,
                );
              }
            });
          }, node);
          revert = () => ctx.revert();
        });
      },
      { threshold: 0.35 },
    );
    observer.observe(node);
    return () => {
      cancelled = true;
      observer.disconnect();
      revert();
    };
  }, [reduce, horizontal]);

  return (
    <ol ref={ref} className={className}>
      {children}
    </ol>
  );
}
