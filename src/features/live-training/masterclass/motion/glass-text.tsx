"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";

import { loadGsap, requestRefresh } from "./gsap";

/**
 * A section title on a frosted-glass plate with a sheen and a blur reveal each time it scrolls into view
 * (ported from the Sales Academy `GlassText`; a plain slide on phones). The text is always in the
 * markup and visible without JavaScript and under reduced motion.
 */
export function GlassText({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || reduce) return;
    let cancelled = false;
    let cleanup = () => {};
    void loadGsap()
      .then(({ gsap }) => {
        if (cancelled) return;
        const mobile = window.matchMedia("(max-width: 899px)").matches;
        const timeline = gsap.timeline({
          scrollTrigger: { trigger: el, start: "top 92%", end: "bottom top", toggleActions: "restart none restart reset" },
        });
        timeline
          .fromTo(
            el,
            mobile ? { y: 14, opacity: 0 } : { x: -28, opacity: 0, filter: "blur(10px)" },
            mobile ? { y: 0, opacity: 1, duration: 0.6, ease: "power3.out" } : { x: 0, opacity: 1, filter: "blur(0px)", duration: 0.9, ease: "power3.out" },
          )
          .fromTo(el.querySelector(".mc-glass__panel"), { opacity: 0, scaleX: 0.94 }, { opacity: 1, scaleX: 1, duration: 0.55, ease: "power2.out" }, 0.05)
          .fromTo(el.querySelector(".mc-glass__sheen"), { backgroundPosition: "140% 0" }, { backgroundPosition: "-40% 0", duration: 1.1, ease: "power2.inOut" }, 0.12);
        requestRefresh();
        cleanup = () => {
          timeline.scrollTrigger?.kill();
          timeline.kill();
        };
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [reduce]);

  return (
    <span ref={ref} className={`mc-glass ${className ?? ""}`}>
      <span className="mc-glass__panel" aria-hidden="true" />
      <span className="relative">{children}</span>
      <span className="mc-glass__sheen" aria-hidden="true" />
    </span>
  );
}
