"use client";

import { useEffect } from "react";

import { loadGsap, MQ, requestRefresh } from "./gsap";

/**
 * Page-wide scroll cinema for the masterclass layout; renders nothing. The hero's cutout sinks and its
 * outlined name drifts and the copy recedes and blurs as the hero leaves (scrub); `[data-mc-reveal]` blocks rise in once; the children
 * of `[data-mc-stagger]` rise one after another. Start states are applied only while the effect runs,
 * so everything is visible without JavaScript and under reduced motion.
 */
export function MasterclassMotion() {
  useEffect(() => {
    const main = document.getElementById("main");
    if (!main) return;
    let cancelled = false;
    let cleanup = () => {};

    void loadGsap()
      .then(({ gsap, ScrollTrigger }) => {
        if (cancelled) return;
        const mm = gsap.matchMedia(main);
        mm.add(MQ.motionOk, () => {
          const hero = main.querySelector<HTMLElement>("[data-mc-hero]");
          if (hero) {
            const leave = { trigger: hero, start: "top top", end: "bottom top", scrub: true };
            gsap.to(hero.querySelector("[data-mc-cutout]"), { yPercent: 12, scale: 1.05, ease: "none", scrollTrigger: leave });
            gsap.to(hero.querySelector("[data-mc-outline]"), { yPercent: -30, ease: "none", scrollTrigger: leave });
            // The Sales Academy hand-off to the film: the copy recedes and blurs (no blur on phones: a scrubbed
            // filter re-rasterizes every frame there).
            const blur = window.matchMedia("(min-width: 768px)").matches ? { filter: "blur(7px)" } : {};
            gsap.to(hero.querySelector("[data-mc-copy]"), { yPercent: -8, autoAlpha: 0.15, scale: 0.96, ...blur, ease: "none", scrollTrigger: leave });
          }

          const reveal = (targets: HTMLElement[], stagger: number) => {
            if (targets.length === 0) return;
            gsap.set(targets, { autoAlpha: 0, y: 40 });
            ScrollTrigger.batch(targets, {
              start: "top 90%",
              once: true,
              onEnter: (batch) => gsap.to(batch, { autoAlpha: 1, y: 0, duration: 0.9, ease: "power3.out", stagger, overwrite: true }),
            });
            // Already scrolled past (a reload mid-page, an anchor link): never leave them hidden.
            targets.forEach((target) => {
              if (target.getBoundingClientRect().bottom < 0) gsap.set(target, { autoAlpha: 1, y: 0 });
            });
          };
          reveal(gsap.utils.toArray<HTMLElement>("[data-mc-reveal], #faq, #register", main), 0.1);
          reveal(gsap.utils.toArray<HTMLElement>("[data-mc-stagger] > *", main), 0.08);
          requestRefresh();
        });

        let frame = 0;
        const observer = new ResizeObserver(() => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(requestRefresh);
        });
        observer.observe(main);
        cleanup = () => {
          observer.disconnect();
          cancelAnimationFrame(frame);
          mm.revert();
        };
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);

  return null;
}
