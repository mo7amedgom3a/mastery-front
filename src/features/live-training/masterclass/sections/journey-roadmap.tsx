"use client";

import { ArrowLeft, Flag, Megaphone, Rocket, Trophy, Wrench, Users } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

import { OutlineWord } from "../../components/outline-word";
import { sectionWord } from "../../content/section-words";
import type { JourneyPhase, MasterclassContent } from "../content/types";
import { loadGsap, MQ, requestRefresh } from "../motion/gsap";

const ICONS: Record<string, typeof Flag> = {
  join: Flag,
  "week-1": Rocket,
  "bootcamp-1": Wrench,
  "week-2": Megaphone,
  "bootcamp-2": Users,
  "week-3": Rocket,
  crown: Trophy,
};

function Node({ phase, index }: { phase: JourneyPhase; index: number }) {
  const Icon = ICONS[phase.id] ?? Flag;
  return (
    <li
      data-mc-node
      data-lit="true"
      className={`mc-tone-${phase.tone} mc-node mc-panel p-6`}
      // Its own grid row on large screens (the sides alternate, each overlapping the previous by half).
      style={{ gridRow: index + 1 }}
    >
      <span aria-hidden="true" className="mc-node__pin" />
      <div className="flex items-center justify-between gap-3">
        <span className="mc-node__dot grid size-11 place-items-center rounded-full border border-[var(--line)]">
          <Icon aria-hidden="true" className="size-5 text-white" />
        </span>
        <span dir="ltr" className="mc-latin text-xs text-fg-muted">
          {String(index + 1).padStart(2, "0")}
        </span>
      </div>
      <h3 className="m-0 text-xl font-bold text-[var(--tone)]">{phase.title}</h3>
      <p className="m-0 text-[15px] leading-7 text-white/85">{phase.text}</p>
      {phase.dates ? <p className="m-0 text-sm font-medium text-fg-muted tabular-nums">{phase.dates}</p> : null}
      <span className="mt-auto inline-flex w-fit items-center gap-2 rounded-full border border-[var(--line)] px-3 py-1 text-xs text-white/80">
        <ArrowLeft aria-hidden="true" className="size-3 text-[var(--tone)]" />
        {phase.support}
      </span>
    </li>
  );
}

/**
 * «رحلتك في مخيم المدرب النجم»: the seven stations from joining to the crowning as a vertical timeline.
 * A rail in the three phase colours draws down as you scroll (GSAP scrub), and each station lights up
 * in its colour as the drawn rail reaches it. On large screens the stations alternate sides of a centre
 * rail; on phones the rail runs down the start edge. Reduced motion and no JS: rail drawn, all lit.
 */
export function JourneyRoadmap({ journey }: { journey: MasterclassContent["journey"] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const track = trackRef.current;
    const fill = fillRef.current;
    if (!track || !fill || reduce) return;
    let cancelled = false;
    let cleanup = () => {};

    void loadGsap()
      .then(({ gsap, ScrollTrigger }) => {
        if (cancelled) return;
        const mm = gsap.matchMedia();
        mm.add(MQ.motionOk, () => {
          const nodes = gsap.utils.toArray<HTMLElement>("[data-mc-node]", track);
          nodes.forEach((node) => (node.dataset.lit = "false"));
          gsap.fromTo(fill, { scaleY: 0 }, { scaleY: 1, ease: "none", scrollTrigger: { trigger: track, start: "top 60%", end: "bottom 60%", scrub: 0.6 } });
          const triggers = nodes.map((node) =>
            ScrollTrigger.create({
              trigger: node,
              start: "top 60%",
              onEnter: () => (node.dataset.lit = "true"),
              onLeaveBack: () => (node.dataset.lit = "false"),
            }),
          );
          requestRefresh();
          return () => {
            triggers.forEach((trigger) => trigger.kill());
            nodes.forEach((node) => (node.dataset.lit = "true"));
          };
        });
        cleanup = () => mm.revert();
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [reduce]);

  return (
    <section id="journey" aria-labelledby="journey-title" className="mc-journey relative isolate">
      <OutlineWord text={sectionWord("journey")} />
      <div className="ma-container">
        <div className="mx-auto max-w-[48rem] text-center">
          <p className="mc-eyebrow m-0">خارطة الطريق</p>
          <h2 id="journey-title" className="t-section m-0 mt-3">
            {journey.title}
          </h2>
          <p className="t-lead m-0 mt-2">{journey.lead}</p>
        </div>

        <div ref={trackRef} className="mc-journey__body mt-14">
          <span aria-hidden="true" className="mc-journey__rail">
            <span ref={fillRef} className="mc-journey__fill" />
          </span>
          <ol className="mc-journey__track m-0 list-none">
          {journey.phases.map((phase, index) => (
            <Node key={phase.id} phase={phase} index={index} />
          ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
