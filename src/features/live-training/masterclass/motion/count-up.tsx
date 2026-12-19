"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

/** "400 مليار دولار" → ["", "400", " مليار دولار"]; null when the text has no number. */
const splitNumber = (text: string) => text.match(/^(\D*?)(\d[\d,.]*)([\s\S]*)$/);

/**
 * A stat that counts up from 0 the first time it is half in view. The final text ("400 مليار دولار",
 * "80%") is what the server renders, so it reads correctly without JavaScript, under reduced motion
 * and for screen readers (the rolling digits are `aria-hidden`); only its leading number rolls.
 */
export function CountUp({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const match = splitNumber(text);

  useEffect(() => {
    const parts = splitNumber(text);
    const node = ref.current;
    if (!node || reduce || !parts || typeof IntersectionObserver === "undefined") return;
    const target = Number(parts[2].replace(/,/g, ""));
    if (!Number.isFinite(target)) return;
    const digits = node.querySelector<HTMLElement>("[data-digits]");
    if (!digits) return;
    let frame = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        const start = performance.now();
        const duration = 1400;
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - t, 4);
          digits.textContent = Math.round(target * eased).toLocaleString("en-US");
          if (t < 1) frame = requestAnimationFrame(tick);
        };
        digits.textContent = "0";
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.5 },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [reduce, text]);

  if (!match) return <span className={className}>{text}</span>;
  return (
    <span ref={ref} className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {match[1]}
        <span data-digits dir="ltr" className="tabular-nums">
          {match[2]}
        </span>
        {match[3]}
      </span>
    </span>
  );
}
