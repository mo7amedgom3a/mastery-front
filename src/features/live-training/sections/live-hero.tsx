"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowDown } from "lucide-react";
import { motion, type Variants } from "motion/react";
import { useEffect, useRef } from "react";

import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { brandBg } from "@/components/ui/brand-colors";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";

import { OutlineWord } from "../components/outline-word";
import { driftOutlineWords } from "../components/outline-word-motion";
import { livePageCopy } from "../content/copy";
import { trainerTheme } from "../model/trainer-theme";
import type { LiveTrainingVM } from "../model/types";

const rise: Variants = {
  hidden: { opacity: 0, y: 28 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] } },
};
const stagger: Variants = { hidden: {}, shown: { transition: { staggerChildren: 0.09, delayChildren: 0.1 } } };

/** Anchor id of a training's card in the stack, shared by the hero index and the stack. */
export const liveCardId = (training: LiveTrainingVM) => `live-${training.catalogSlug}`;

/**
 * `/live` hero: a black band with a poster-scale "LIVE" watermark that drifts (GSAP scrub) as the
 * page scrolls, the title block rising in (Motion), and a numbered "broadcast schedule" that jumps to
 * each training's card in the stack below. Forced dark like the landing spotlight. Motion honours
 * `MotionConfig reducedMotion="user"`; the GSAP drift is skipped under reduced motion.
 */
export function LiveHero({ trainings }: { trainings: LiveTrainingVM[] }) {
  const root = useRef<HTMLElement>(null);
  const copy = livePageCopy.hero;
  const next = trainings.find((training) => training.scheduled && training.startsAt);

  useEffect(() => {
    const scope = root.current;
    if (!scope) return;
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia(scope);
    media.add("(prefers-reduced-motion: no-preference)", () => {
      driftOutlineWords(gsap, scope);
      const trigger = { trigger: scope, start: "top top", end: "bottom top", scrub: true };
      gsap.to("[data-hero-watermark]", { yPercent: 35, xPercent: -6, ease: "none", scrollTrigger: trigger });
      gsap.to("[data-hero-body]", { yPercent: -8, opacity: 0.4, ease: "none", scrollTrigger: trigger });
    });
    return () => media.revert();
  }, []);

  return (
    <header ref={root} className="relative isolate overflow-hidden">
      {/* Spotlight cone: one soft coral pool of light from above, behind everything. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-1/3 -z-10 mx-auto h-[140%] max-w-[70rem] bg-[radial-gradient(ellipse_at_top,color-mix(in_srgb,var(--coral)_22%,transparent),transparent_62%)]"
      />
      <span
        aria-hidden="true"
        data-hero-watermark
        dir="ltr"
        className="t-poster pointer-events-none absolute inset-x-0 -bottom-[0.12em] -z-10 text-center text-[clamp(8rem,34vw,30rem)] leading-[0.8] text-line select-none [mask-image:linear-gradient(to_bottom,black_30%,transparent_95%)]"
      >
        {copy.watermark}
      </span>

      <OutlineWord text={copy.outline} />

      <div data-hero-body className="ma-container grid grid-cols-1 gap-12 py-16 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] md:items-end md:py-24 short:py-12">
        <motion.div variants={stagger} initial="hidden" animate="shown" className="flex flex-col items-start">
          <Breadcrumbs items={[{ name: "الرئيسية", href: routes.home }, { name: livePageCopy.title, href: routes.live }]} className="mb-8" />
          <motion.span variants={rise} className="ma-tag ma-tag--coral gap-2">
            <span aria-hidden="true" className="size-2 animate-pulse bg-ink motion-reduce:animate-none" />
            {livePageCopy.kicker}
          </motion.span>
          {/* Visible from the first paint: the heading is the LCP element, so it doesn't wait for hydration. */}
          <h1 className="t-hero m-0 mt-6">{livePageCopy.title}</h1>
          <motion.p variants={rise} className="t-lead m-0 mt-6 max-w-[38rem]">
            {livePageCopy.lead}
          </motion.p>

          {trainings.length > 0 ? (
            <motion.dl variants={rise} className="m-0 mt-10 grid grid-cols-2 gap-x-10 gap-y-2 border-t border-line pt-6 short:mt-6">
              <div>
                <dt className="text-sm text-fg-muted">{copy.count(trainings.length)}</dt>
                <dd className="m-0 mt-1 text-3xl font-bold tabular-nums">{trainings.length}</dd>
              </div>
              {next ? (
                <div>
                  <dt className="text-sm text-fg-muted">{copy.nextStart}</dt>
                  <dd className="m-0 mt-1 text-lg font-bold">{next.dateRange}</dd>
                </div>
              ) : null}
            </motion.dl>
          ) : null}

          {trainings.length > 0 ? (
            <motion.a
              variants={rise}
              href="#live-list"
              className="ma-btn ma-btn--soft ma-btn--lg group mt-8 short:mt-6"
            >
              {copy.scrollCue}
              <ArrowDown aria-hidden="true" className="size-4 transition-transform group-hover:translate-y-0.5 motion-reduce:transition-none" />
            </motion.a>
          ) : null}
        </motion.div>

        {trainings.length > 0 ? (
          <motion.nav
            aria-label={copy.indexLabel}
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-panel border border-line bg-surface/60 p-2 backdrop-blur-sm"
          >
            <p className="m-0 flex items-center gap-2 px-3 pt-2 pb-3 text-xs font-bold tracking-wide text-fg-muted">
              <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-coral motion-reduce:animate-none" />
              {copy.onAir}
            </p>
            <ol className="m-0 list-none p-0">
              {trainings.map((training, index) => {
                const theme = trainerTheme(training);
                return (
                <li key={training.id}>
                  <a
                    href={`#${liveCardId(training)}`}
                    className="group flex min-h-11 items-center gap-3 rounded-photo px-3 py-2.5 text-fg no-underline transition-colors hover:bg-[var(--fill-soft)] focus-visible:bg-[var(--fill-soft)]"
                  >
                    <span aria-hidden="true" className="w-6 shrink-0 font-[family-name:var(--font-condensed)] text-lg font-bold text-fg-muted tabular-nums group-hover:text-coral">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span
                      aria-hidden="true"
                      className={cn("size-2.5 shrink-0 rounded-full", !theme && brandBg[training.color])}
                      style={theme ? { background: theme.swatch } : undefined}
                    />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{training.title}</span>
                    <span className="hidden shrink-0 text-xs text-fg-muted sm:inline">{training.dateRange}</span>
                  </a>
                </li>
                );
              })}
            </ol>
          </motion.nav>
        ) : null}
      </div>
    </header>
  );
}
