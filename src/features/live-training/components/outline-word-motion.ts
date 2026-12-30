import type { gsap as Gsap } from "gsap";

/** Each vertical word drifts slightly against the scroll while its section passes. The hero drives its own. */
export function driftOutlineWords(gsap: typeof Gsap, scope: HTMLElement) {
  gsap.utils.toArray<HTMLElement>("[data-outline-rail]:not(.live-rail--hero)", scope).forEach((rail) => {
    gsap.fromTo(
      rail.querySelector("[data-outline-word]"),
      { yPercent: 4 },
      { yPercent: -4, ease: "none", scrollTrigger: { trigger: rail, start: "top bottom", end: "bottom top", scrub: true } },
    );
  });
}
