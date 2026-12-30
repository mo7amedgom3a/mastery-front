"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect } from "react";

import { driftOutlineWords } from "../components/outline-word-motion";

/**
 * Scroll cinema for `/live/{slug}`; renders nothing. As the hero leaves, the trainer cutout sinks,
 * the poster watermark drifts the other way and the copy fades back (GSAP scrub). Below it, each
 * content section rises in once as it enters the viewport. Everything is visible without JavaScript
 * and under `prefers-reduced-motion` (the start state is only applied while the effect runs).
 */
export function LiveDetailMotion() {
  useEffect(() => {
    const main = document.getElementById("main");
    if (!main) return;
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia(main);

    media.add("(prefers-reduced-motion: no-preference)", () => {
      const hero = main.querySelector<HTMLElement>("[data-live-hero]");
      if (hero) {
        const leave = { trigger: hero, start: "top top", end: "bottom top", scrub: true };
        gsap.to(hero.querySelector("[data-hero-cutout]"), { yPercent: 10, scale: 1.04, ease: "none", scrollTrigger: leave });
        gsap.to(hero.querySelector("[data-hero-watermark]"), { yPercent: 35, ease: "none", scrollTrigger: leave });
        gsap.to(hero.querySelector(".grid > div:first-child"), { yPercent: -6, autoAlpha: 0.35, ease: "none", scrollTrigger: leave });
      }

      driftOutlineWords(gsap, main);

      // Main-column blocks and the full-width bands under the hero (never the hero or the nav).
      // The vertical word stays out of it: it is there from the start.
      const sections = gsap.utils.toArray<HTMLElement>("section:not([data-live-hero]) > :not([data-outline-rail])", main);
      gsap.set(sections, { autoAlpha: 0, y: 48 });
      ScrollTrigger.batch(sections, {
        start: "top 88%",
        once: true,
        onEnter: (batch) =>
          gsap.to(batch, { autoAlpha: 1, y: 0, duration: 0.9, ease: "power3.out", stagger: 0.12, overwrite: true }),
      });
      // Sections already scrolled past (a reload mid-page, an anchor link) must not stay hidden.
      ScrollTrigger.refresh();
      sections.forEach((section) => {
        if (section.getBoundingClientRect().bottom < 0) gsap.set(section, { autoAlpha: 1, y: 0 });
      });
    });

    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => ScrollTrigger.refresh());
    });
    observer.observe(main);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      media.revert();
    };
  }, []);

  return null;
}
