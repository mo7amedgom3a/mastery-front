"use client";

import { BarChart3, Check, Megaphone, Package, Sparkles, X } from "lucide-react";
import { useReducedMotion } from "motion/react";
import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";

import { Markdown } from "@/components/content/markdown";

import { OutlineWord } from "../../components/outline-word";
import { sectionWord } from "../../content/section-words";
import type { LiveSection } from "../../readme/parse-live-readme";
import { sectionElements } from "../../readme/parse-live-readme";
import type { MasterclassContent, OutcomePillar } from "../content/types";
import { Mark, MarkerText } from "../motion/marker-text";

type Group = { title: string; items: string[] };
/** static: server / no JS / reduced motion (final picture) · idle: armed, waiting for the view · play. */
type SceneState = "static" | "idle" | "play";

const ICONS = { spark: Sparkles, megaphone: Megaphone, chart: BarChart3 } as const;
/** The scene follows the claim markers closely, so the card is never an empty frame for long. */
const AFTER_CLAIM = 450;
/** One loop: the scene plays and holds the final picture, then rewinds and plays again. */
const PLAY_MS = 6200;
const REWIND_MS = 700;
const pad = (n: number) => String(n).padStart(2, "0");
const delay = (ms: number) => ({ "--d": `${AFTER_CLAIM + ms}ms` }) as CSSProperties;

/**
 * Arms the card after hydration, plays it as soon as it starts entering the screen and keeps replaying
 * it (play → hold → rewind) while it is on screen. Leaving the screen rewinds it, so coming back plays
 * it from the start.
 */
function usePlayOnView<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const reduce = useReducedMotion();
  const [state, setState] = useState<SceneState>("static");

  useEffect(() => {
    const node = ref.current;
    if (!node || reduce || typeof IntersectionObserver === "undefined") return;
    let timer = 0;
    const stop = () => window.clearTimeout(timer);
    const loop = () => {
      setState("play");
      timer = window.setTimeout(() => {
        setState("idle");
        timer = window.setTimeout(loop, REWIND_MS);
      }, PLAY_MS);
    };
    // Async so the armed (hidden) state is a separate commit from hydration.
    const arm = requestAnimationFrame(() => setState((s) => (s === "static" ? "idle" : s)));
    const observer = new IntersectionObserver(
      ([entry]) => {
        stop();
        if (entry?.isIntersecting) {
          // Two frames: the idle picture paints first, so the transitions always run.
          timer = window.setTimeout(loop, 32);
        } else {
          setState("idle");
        }
      },
      { threshold: 0.12 },
    );
    observer.observe(node);
    return () => {
      cancelAnimationFrame(arm);
      stop();
      observer.disconnect();
    };
  }, [reduce]);

  return [ref, reduce ? "static" : state] as const;
}

/** صناعة القيمة: the product being built, each outcome a layer that slots in while readiness fills. */
function BuildScene({ group }: { group: Group }) {
  return (
    <div className="mc-build">
      <div className="mc-build__head">
        <span className="flex items-center gap-2 font-bold">
          <Package aria-hidden="true" className="size-4 text-accent" />
          منتجك التدريبي
        </span>
        <span className="text-xs text-fg-muted">جاهزية</span>
      </div>
      <div aria-hidden="true" className="mc-build__meter">
        <span className="mc-build__fill" style={delay(0)} />
      </div>
      <ol className="mc-build__layers">
        {group.items.map((item, i) => (
          <li key={item} className="mc-build__layer" style={delay(250 + i * 380)}>
            <span dir="ltr" className="mc-build__index">
              {pad(i + 1)}
            </span>
            {item}
            <Check aria-hidden="true" className="ms-auto size-4 shrink-0 text-accent" />
          </li>
        ))}
      </ol>
    </div>
  );
}

/** الحضور والانتشار: a broadcast; waves ripple out of the megaphone and each outcome lands around it. */
function ReachScene({ group }: { group: Group }) {
  const spots = ["mc-reach__chip--a", "mc-reach__chip--b", "mc-reach__chip--c", "mc-reach__chip--d"];
  return (
    <div className="mc-reach">
      <div className="mc-reach__core" style={delay(0)}>
        <span aria-hidden="true" className="mc-reach__wave" />
        <span aria-hidden="true" className="mc-reach__wave mc-reach__wave--2" />
        <span aria-hidden="true" className="mc-reach__wave mc-reach__wave--3" />
        <Megaphone aria-hidden="true" className="relative size-7" />
      </div>
      <ul className="contents">
        {group.items.map((item, i) => (
          <li key={item} className={`mc-reach__chip ${spots[i % spots.length]}`} style={delay(350 + i * 300)}>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** النمو والاستمرار: a growth curve draws up; each outcome is a milestone the line reaches. */
function GrowthScene({ group }: { group: Group }) {
  const points = [
    [30, 176],
    [140, 128],
    [250, 86],
    [370, 28],
  ].slice(0, group.items.length);
  const line = "M10 184 C 60 178, 90 160, 140 128 S 210 104, 250 86 S 330 48, 390 20";
  return (
    <div className="mc-growth">
      <svg viewBox="0 0 400 200" className="mc-growth__chart" aria-hidden="true">
        {[50, 100, 150].map((y) => (
          <line key={y} x1="0" x2="400" y1={y} y2={y} className="mc-growth__grid" />
        ))}
        <path d={`${line} L 390 200 L 10 200 Z`} className="mc-growth__area" style={delay(600)} />
        <path d={line} pathLength={1} className="mc-growth__line" style={delay(0)} />
        {points.map(([x, y], i) => (
          <g key={i} className="mc-growth__point" style={{ ...delay(250 + i * 420), transformOrigin: `${x}px ${y}px` }}>
            <circle cx={x} cy={y} r="11" />
            <text x={x} y={y + 4} textAnchor="middle">
              {i + 1}
            </text>
          </g>
        ))}
      </svg>
      <ol className="mc-growth__legend">
        {group.items.map((item, i) => (
          <li key={item} style={delay(250 + i * 420)}>
            <span dir="ltr" className="mc-growth__num">
              {i + 1}
            </span>
            {item}
          </li>
        ))}
      </ol>
    </div>
  );
}

const SCENES = { spark: BuildScene, megaphone: ReachScene, chart: GrowthScene } as const;

function PillarCard({ group, pillar, index, outcomes }: { group: Group; pillar?: OutcomePillar; index: number; outcomes: MasterclassContent["outcomes"] }) {
  const [ref, state] = usePlayOnView<HTMLElement>();
  const kind = pillar?.icon ?? (["spark", "megaphone", "chart"] as const)[index % 3];
  const Icon = ICONS[kind];
  const Scene = SCENES[kind];

  return (
    <article ref={ref} data-scene={state} aria-labelledby={`pillar-${index}`} className="mc-pillar mc-panel">
      <div className="mc-pillar__copy">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-full bg-[var(--fill-soft)]">
            <Icon aria-hidden="true" className="size-5 text-accent" />
          </span>
          <span dir="ltr" aria-hidden="true" className="mc-pillar__num">
            {pad(index + 1)}
          </span>
        </div>
        <h3 id={`pillar-${index}`} className="m-0 mt-4 text-2xl font-bold md:text-3xl">
          {group.title}
        </h3>
        {pillar ? <p className="m-0 mt-1 text-sm text-fg-muted">{pillar.by}</p> : null}
        {pillar ? (
          <MarkerText className="mc-cmp__claim mt-6" show={state !== "idle"} gap={180}>
            <p className="mc-cmp__old">
              <X aria-hidden="true" />
              <span className="mc-cmp__tag">{outcomes.oldTag}</span>
              <Mark type="strike" color="color-mix(in srgb, var(--pink) 70%, transparent)">
                {pillar.old}
              </Mark>
            </p>
            <p className="mc-cmp__new">
              <Check aria-hidden="true" />
              <span className="mc-cmp__tag mc-cmp__tag--new">{outcomes.nextTag}</span>
              <Mark type="underline" color="var(--coral)">
                {pillar.next}
              </Mark>
            </p>
          </MarkerText>
        ) : null}
      </div>
      <div className="mc-pillar__scene">
        <Scene group={group} />
      </div>
    </article>
  );
}

/**
 * «ماذا ستحقق من البرنامج؟»: the three pillars one after another, each a card with the Sales Academy
 * before/after claim (the usual way struck through, the Training Star way underlined by a hand-drawn
 * marker) and its own scene: صناعة القيمة builds a product layer by layer, الحضور والانتشار broadcasts
 * outward, النمو والاستمرار draws a growth curve through milestones. Each card loops while on screen; the
 * final picture is the server render (no JS, reduced motion). Outcomes come from the README
 * `:::training` groups, the before/after lines from `content.outcomes`.
 */
export function OutcomesCompare({ section, outcomes }: { section: LiveSection; outcomes: MasterclassContent["outcomes"] }) {
  const training = sectionElements(section).find((element) => element.kind === "training");
  const groups: Group[] = training && training.kind === "training" ? training.groups : [];
  const prose = section.segments.flatMap((segment) => (segment.kind === "markdown" ? [segment.text] : []));
  if (groups.length === 0) return null;

  return (
    <section id={section.id} aria-labelledby={`${section.id}-title`} className="relative isolate py-16 md:py-24">
      <OutlineWord text={sectionWord(section.id)} />
      <div className="ma-container">
        <div className="mx-auto max-w-[48rem] text-center">
          <h2 id={`${section.id}-title`} className="t-section m-0">
            {section.title}
          </h2>
          {prose.length > 0 ? <Markdown source={prose.join("\n\n")} className="mx-auto mt-4 text-lg leading-9 text-fg-muted" /> : null}
        </div>
        <div className="mx-auto mt-12 flex max-w-[68rem] flex-col gap-6">
          {groups.map((group, index) => (
            <PillarCard key={group.title} group={group} pillar={outcomes.pillars.find((p) => p.title === group.title)} index={index} outcomes={outcomes} />
          ))}
        </div>
      </div>
    </section>
  );
}
