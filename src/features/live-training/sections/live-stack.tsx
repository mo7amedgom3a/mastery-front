"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { motion } from "motion/react";
import { useEffect, useRef, type CSSProperties } from "react";

import { cn } from "@/lib/cn";

import { OutlineWord } from "../components/outline-word";
import { livePageCopy } from "../content/copy";
import { trainerTheme } from "../model/trainer-theme";
import type { LiveTrainingVM } from "../model/types";
import { liveCardId } from "./live-hero";
import { SpotlightInner } from "./live-spotlight";

/**
 * Viewports where a whole card fits under the sticky header, so stacking never hides a card's CTA.
 * Below it the cards scroll as a plain list. Kept in step with the media-query sticky class below (same query).
 */
const STACK_QUERY = "(min-width: 768px) and (min-height: 720px)";

/**
 * Every open live training as a cinematic spotlight card (the landing banner's look), stacked on
 * scroll: each card pins under the header a little lower than the one before; as the next card
 * slides over it, the pinned one sinks back (GSAP scrub: scale + shade) and its trainer cutout
 * drifts. Each card's content rises in once on entry (Motion). Reduced motion: the cards still stack
 * (CSS sticky) but nothing animates.
 */
export function LiveStack({ trainings }: { trainings: LiveTrainingVM[] }) {
  const root = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const scope = root.current;
    if (!scope) return;
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia(scope);

    media.add(`${STACK_QUERY} and (prefers-reduced-motion: no-preference)`, () => {
      const cards = gsap.utils.toArray<HTMLElement>("[data-stack-card]", scope);
      cards.forEach((card, index) => {
        const cutout = card.querySelector("[data-live-cutout]");
        const watermark = card.querySelector("[data-live-watermark]");
        // While the card itself travels up to its pin: the watermark slides against it.
        if (watermark) {
          gsap.fromTo(
            watermark,
            { yPercent: 30 },
            { yPercent: 0, ease: "none", scrollTrigger: { trigger: card, start: "top bottom", end: "top 20%", scrub: true } },
          );
        }

        const next = cards[index + 1];
        if (!next) return;
        // The card in front stays at full colour: it only sinks back once the next card is really
        // sliding over it (its top past 65% of the screen) and has finished by the time the next
        // one pins (its sticky `top`, read live so a resize or layout shift re-measures it).
        const sink = {
          trigger: next,
          start: "top 65%",
          end: () => `top ${Number.parseFloat(getComputedStyle(next).top) || 0}px`,
          scrub: 0.4,
          invalidateOnRefresh: true,
        };
        gsap.fromTo(card.querySelector("[data-stack-face]"), { scale: 1 }, { scale: 0.95, ease: "none", scrollTrigger: sink });
        gsap.fromTo(card.querySelector("[data-stack-shade]"), { opacity: 0 }, { opacity: 0.5, ease: "power1.in", scrollTrigger: sink });
        if (cutout) gsap.fromTo(cutout, { yPercent: 0 }, { yPercent: 6, ease: "none", scrollTrigger: sink });
      });
    });

    // Trigger positions are measured once; re-measure whenever the stack changes height (fonts and
    // images settling, a resize, new trainings) so no card dims early on stale numbers.
    let frame = 0;
    const refresh = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => ScrollTrigger.refresh());
    };
    const observer = new ResizeObserver(refresh);
    observer.observe(scope);
    void document.fonts?.ready.then(refresh);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      media.revert();
    };
  }, [trainings]);

  return (
    <section id="live-list" aria-label={livePageCopy.stack.label} className="relative pb-24">
      <ol ref={root} className="m-0 flex list-none flex-col gap-6 px-2 py-0 sm:px-3 md:gap-[12svh] lg:px-4">
        {trainings.map((training, index) => {
          const theme = trainerTheme(training);
          return (
          <li
            key={training.id}
            id={liveCardId(training)}
            data-stack-card
            style={{ "--stack-top": `calc(var(--header-h) + 0.75rem + ${index * 0.75}rem)`, zIndex: index + 1 } as CSSProperties}
            className="scroll-mt-[calc(var(--header-h)+1rem)] [@media(min-width:768px)_and_(min-height:720px)]:sticky [@media(min-width:768px)_and_(min-height:720px)]:top-[var(--stack-top)]"
          >
            <article
              data-stack-face
              aria-labelledby={`live-card-title-${training.id}`}
              style={theme?.vars}
              className={cn(
                "relative isolate origin-top overflow-hidden rounded-panel border bg-surface shadow-[0_-24px_60px_-20px_rgb(0_0_0/0.8)] will-change-transform",
                theme ? "border-[color-mix(in_srgb,var(--theme-primary)_45%,transparent)]" : "border-line",
              )}
            >
              {/* Backdrop: a soft pool of the trainer's colour (or the brand coral) under a dot grid that
                  fades out toward the edges. */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_25%_100%,var(--theme-glow,rgb(255_101_85/0.3)),transparent_60%)]" />
                <div className="absolute inset-0 bg-[radial-gradient(circle,color-mix(in_srgb,var(--theme-accent,var(--text))_32%,transparent)_1px,transparent_1.6px)] bg-[length:18px_18px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_80%)]" />
              </div>
              <OutlineWord text={training.titleEn} />
              <span
                aria-hidden="true"
                className="absolute end-5 top-5 z-10 font-[family-name:var(--font-condensed)] text-sm font-bold tracking-[0.2em] text-fg-muted tabular-nums sm:end-8 sm:top-8 md:end-10 md:top-10"
                dir="ltr"
              >
                {livePageCopy.stack.position(index, trainings.length)}
              </span>
              <motion.div
                initial={{ opacity: 0, y: 48 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
              >
                <SpotlightInner training={training} variant="card" theme={theme} titleId={`live-card-title-${training.id}`} />
              </motion.div>
              {/* Darkens the card as the next one covers it (GSAP); never catches clicks. */}
              <div aria-hidden="true" data-stack-shade className="pointer-events-none absolute inset-0 bg-ink opacity-0" />
            </article>
          </li>
          );
        })}
      </ol>
    </section>
  );
}
