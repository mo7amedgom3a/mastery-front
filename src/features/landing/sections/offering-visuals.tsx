"use client";

import { clsx } from "clsx";
import type { gsap as GsapType } from "gsap";
import { Sparkles } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { useTabPanel } from "@/components/motion/autoplay-tabs";
import { loadGsapCore } from "@/components/motion/gsap";
import { brandBg, type BrandColor } from "@/components/ui/brand-colors";

import type { OfferingId } from "../content/offerings";

type Gsap = typeof GsapType;
type Timeline = ReturnType<Gsap["timeline"]>;
/** Adds the scene's entrance to `intro` and its idle loop (played after the entrance) to `loop`. */
export type SceneBuild = (gsap: Gsap, intro: Timeline, loop: Timeline) => void;

/** `[data-part="name"]`, scoped to the scene by the GSAP context. */
export const p = (name: string) => `[data-part="${name}"]`;

/**
 * Runs a scene's GSAP timelines while its tab panel is shown and on screen. The markup is the
 * scene's final state, so SSR, crawlers and reduced motion see a complete still picture; the
 * entrance animates *from* other values. Leaving the panel reverts everything back to that markup.
 * The idle loop holds still while the visitor has paused the tabs (WCAG 2.2.2).
 * `build` must be stable (the scenes pass module-level functions).
 */
export function useScene(build: SceneBuild) {
  const root = useRef<HTMLDivElement>(null);
  const { active, visible, paused } = useTabPanel();
  const reduce = useReducedMotion();
  const loopRef = useRef<Timeline | null>(null);
  const [ready, setReady] = useState(0);

  useEffect(() => {
    const node = root.current;
    if (!node || reduce || !active || !visible) return;
    let cancelled = false;
    let revert = () => {};
    void loadGsapCore().then((gsap) => {
      if (cancelled) return;
      const ctx = gsap.context(() => {
        const loop = gsap.timeline({ paused: true, repeat: -1 });
        const intro = gsap.timeline({
          defaults: { ease: "power3.out", duration: 0.6 },
          // Let the panel's own cross-fade land first.
          delay: 0.15,
          onComplete: () => {
            loopRef.current = loop;
            setReady((count) => count + 1);
          },
        });
        build(gsap, intro, loop);
      }, node);
      revert = () => ctx.revert();
    });
    return () => {
      cancelled = true;
      loopRef.current = null;
      revert();
    };
  }, [active, visible, reduce, build]);

  useEffect(() => {
    const loop = loopRef.current;
    if (!loop) return;
    if (paused) loop.pause();
    else loop.play();
  }, [paused, ready]);

  return root;
}

export function Stage({
  color,
  build,
  className,
  children,
}: {
  color: BrandColor;
  build: SceneBuild;
  /** Overrides the default aspect ratio (or anything else on the frame). */
  className?: string;
  children: ReactNode;
}) {
  const ref = useScene(build);
  return (
    <div
      ref={ref}
      aria-hidden="true"
      // Shapes are placed left to right whatever the page direction.
      dir="ltr"
      className={clsx(
        "relative aspect-[16/11] w-full overflow-hidden rounded-panel border border-line text-ink select-none md:aspect-[5/4]",
        brandBg[color],
        className,
      )}
    >
      {children}
    </div>
  );
}

export const card = "absolute rounded-xl border-2 border-ink bg-white";

function Person({ className }: { className?: string }) {
  return (
    <span className={clsx("absolute flex flex-col items-center", className)}>
      <span className="block aspect-square w-[38%] rounded-full bg-ink" />
      <span className="mt-[6%] block aspect-[2/1] w-[78%] rounded-t-full bg-ink" />
    </span>
  );
}

function PlayGlyph() {
  return (
    <span className="ms-[12%] block size-0 border-y-[9px] border-s-[15px] border-y-transparent border-s-white" />
  );
}

function Lines({ count = 2, className }: { count?: number; className?: string }) {
  return (
    <span className={clsx("flex flex-col gap-[0.35rem]", className)}>
      {Array.from({ length: count }, (_, index) => (
        <span key={index} className={clsx("block h-1.5 rounded-full bg-ink/20", index === count - 1 ? "w-3/5" : "w-full")} />
      ))}
    </span>
  );
}

/* ---------- Scenes ---------- */

const coursesBuild: SceneBuild = (gsap, intro, loop) => {
  intro
    .from(p("player"), { y: 40, autoAlpha: 0, rotate: -3 })
    .from(p("lesson"), { x: 30, autoAlpha: 0, stagger: 0.09 }, "-=0.35")
    .from(p("play"), { scale: 0, ease: "back.out(2.4)" }, "-=0.3")
    .from(p("progress"), { scaleX: 0, duration: 1.1, ease: "power2.inOut" }, "-=0.2")
    .from(p("tick"), { scale: 0, stagger: 0.12, ease: "back.out(3)", duration: 0.35 }, "-=0.6");
  loop
    .fromTo(p("progress"), { scaleX: 0.15 }, { scaleX: 1, duration: 4, ease: "none" }, 0)
    .to(p("play"), { scale: 1.12, duration: 0.6, yoyo: true, repeat: 3, ease: "sine.inOut" }, 0)
    .to(p("tick"), { scale: 1.25, duration: 0.2, yoyo: true, repeat: 1, stagger: 0.5 }, 1.2);
};

function CoursesScene({ color }: { color: BrandColor }) {
  return (
    <Stage color={color} build={coursesBuild}>
      <div data-part="player" className={clsx(card, "inset-y-[14%] start-[7%] end-[34%] overflow-hidden")}>
        <div className="absolute inset-x-0 top-0 bottom-[26%] bg-ink/[0.06]" />
        <span data-part="play" className="absolute start-1/2 top-[37%] grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-ink">
          <PlayGlyph />
        </span>
        <div className="absolute inset-x-[8%] bottom-[11%] h-2 overflow-hidden rounded-full bg-ink/15">
          <span data-part="progress" className="block h-full w-[64%] origin-left rounded-full bg-coral" />
        </div>
      </div>
      <div className="absolute inset-y-[14%] end-[6%] flex w-[23%] flex-col justify-between">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} data-part="lesson" className="relative flex h-[21%] items-center gap-2 rounded-lg border-2 border-ink bg-white px-2">
            <span data-part={index < 2 ? "tick" : undefined} className={clsx("size-3 shrink-0 rounded-full", index < 2 ? "bg-green" : "border-2 border-ink/30")} />
            <Lines count={1} className="flex-1" />
          </div>
        ))}
      </div>
    </Stage>
  );
}

const diplomasBuild: SceneBuild = (gsap, intro, loop) => {
  intro
    .from(p("step"), { scaleY: 0, transformOrigin: "50% 100%", stagger: 0.1, ease: "power4.out" })
    .from(p("badge"), { scale: 0, rotate: -60, ease: "back.out(2)", duration: 0.7 }, "-=0.2")
    .from(p("ribbon"), { scaleY: 0, transformOrigin: "50% 0%", stagger: 0.08 }, "-=0.35")
    .from(p("learner"), { y: -40, autoAlpha: 0, ease: "bounce.out", duration: 0.8 }, "-=0.4");
  // Step centres and tops, matching DIPLOMA_STEPS (left + 8.5%, bottom 8% + height).
  const hops = ["32.5%", "50.5%", "68.5%"];
  const heights = ["42%", "54%", "66%"];
  hops.forEach((left, index) => {
    loop
      .to(p("learner"), { left, duration: 0.5, ease: "power1.inOut" }, index * 0.9 + 0.4)
      .to(p("learner"), { keyframes: [{ y: -26, duration: 0.25, ease: "power2.out" }, { y: 0, duration: 0.25, ease: "power2.in" }] }, "<")
      .to(p("learner"), { bottom: heights[index], duration: 0.25 }, "<0.25");
  });
  loop
    .to(p("badge"), { rotate: 12, scale: 1.1, duration: 0.3, yoyo: true, repeat: 1, ease: "sine.inOut" })
    .set(p("learner"), { left: "14.5%", bottom: "30%" }, "+=0.8");
};

const DIPLOMA_STEPS = [
  { left: "6%", height: "22%" },
  { left: "24%", height: "34%" },
  { left: "42%", height: "46%" },
  { left: "60%", height: "58%" },
];

function DiplomasScene({ color }: { color: BrandColor }) {
  const steps = DIPLOMA_STEPS;
  return (
    <Stage color={color} build={diplomasBuild}>
      {steps.map((step, index) => (
        <div
          key={step.left}
          data-part="step"
          className={clsx(card, "bottom-[8%] w-[17%] rounded-b-none border-b-0 p-2")}
          style={{ left: step.left, height: step.height }}
        >
          <span className="mb-2 block text-xs font-bold tabular-nums">0{index + 1}</span>
          <Lines count={2} />
        </div>
      ))}
      <span data-part="learner" className="absolute size-6 -translate-x-1/2 rounded-full border-2 border-ink bg-coral" style={{ left: "14.5%", bottom: "30%" }} />
      <div className="absolute end-[3%] top-[6%] w-[16%]">
        <span data-part="ribbon" className="absolute start-[22%] top-[62%] block h-[70%] w-[22%] -rotate-12 bg-coral" />
        <span data-part="ribbon" className="absolute end-[22%] top-[62%] block h-[70%] w-[22%] rotate-12 bg-coral" />
        <span data-part="badge" className="relative grid aspect-square w-full place-items-center rounded-full border-2 border-ink bg-white">
          <span className="block size-[62%] rounded-full border-2 border-dashed border-ink bg-yellow" />
        </span>
      </div>
    </Stage>
  );
}

const liveBuild: SceneBuild = (gsap, intro, loop) => {
  intro
    .from(p("screen"), { scale: 0.86, autoAlpha: 0, ease: "back.out(1.6)" })
    .from(p("tag"), { x: -20, autoAlpha: 0 }, "-=0.3")
    .from(p("attendee"), { scale: 0, stagger: 0.07, ease: "back.out(2.5)", duration: 0.4 }, "-=0.2")
    .from(p("bubble"), { x: 30, autoAlpha: 0, stagger: 0.12 }, "-=0.3");
  loop
    .to(p("dot"), { autoAlpha: 0.25, duration: 0.5, yoyo: true, repeat: 7, ease: "sine.inOut" }, 0)
    .to(p("bubble"), { y: -6, duration: 0.4, stagger: { each: 0.6, yoyo: true, repeat: 1 }, ease: "sine.inOut" }, 0.3)
    .to(p("attendee"), { y: -5, duration: 0.25, stagger: { each: 0.3, yoyo: true, repeat: 1 } }, 1.4);
}

function LiveScene({ color }: { color: BrandColor }) {
  return (
    <Stage color={color} build={liveBuild}>
      <div data-part="screen" className={clsx(card, "inset-y-[10%] start-[6%] end-[31%] overflow-hidden")}>
        <div className="absolute inset-x-0 top-0 bottom-[28%] bg-ink/[0.06]" />
        <Person className="start-[30%] top-[16%] w-[40%]" />
        <span data-part="tag" className="absolute start-3 top-3 flex items-center gap-1.5 rounded-md bg-ink px-2 py-1 text-[0.7rem] font-bold tracking-wider text-white">
          <span data-part="dot" className="block size-2 rounded-full bg-coral" />
          LIVE
        </span>
        <div className="absolute inset-x-[6%] bottom-[7%] flex justify-between">
          {["bg-yellow", "bg-sky", "bg-green", "bg-lilac", "bg-coral"].map((tone) => (
            <span key={tone} data-part="attendee" className={clsx("block size-7 rounded-full border-2 border-ink md:size-8", tone)} />
          ))}
        </div>
      </div>
      <div className="absolute inset-y-[14%] end-[5%] flex w-[23%] flex-col justify-center gap-3">
        {["w-full", "w-4/5 self-end", "w-11/12"].map((width) => (
          <span key={width} data-part="bubble" className={clsx("block rounded-lg rounded-bl-none border-2 border-ink bg-white p-2", width)}>
            <Lines count={2} />
          </span>
        ))}
      </div>
    </Stage>
  );
}

const packagesBuild: SceneBuild = (gsap, intro, loop) => {
  intro
    .from(p("box"), { y: 50, autoAlpha: 0 })
    .from(p("pkg-card"), {
      x: (index: number) => [-140, 0, 140][index],
      y: (index: number) => [-30, -90, -30][index],
      rotate: (index: number) => [-24, 0, 24][index],
      autoAlpha: 0,
      stagger: 0.12,
      duration: 0.8,
      ease: "back.out(1.3)",
    }, "-=0.25")
    .from(p("count"), { scale: 0, ease: "back.out(3)", duration: 0.4 }, "-=0.2");
  loop
    .to(p("pkg-card"), { y: -14, duration: 0.45, stagger: 0.35, yoyo: true, repeat: 1, ease: "sine.inOut" }, 0.5)
    .to(p("count"), { scale: 1.2, rotate: 10, duration: 0.25, yoyo: true, repeat: 1 }, 2.2)
    .to({}, { duration: 1.2 });
};

function PackagesScene({ color }: { color: BrandColor }) {
  const cards = [
    { tone: "bg-coral", place: "start-[22%] -rotate-6" },
    { tone: "bg-yellow", place: "start-[37%]" },
    { tone: "bg-sky", place: "start-[52%] rotate-6" },
  ];
  return (
    <Stage color={color} build={packagesBuild}>
      {cards.map((item) => (
        <div key={item.tone} className={clsx("absolute top-[12%] w-[26%]", item.place)}>
          <div data-part="pkg-card" className="overflow-hidden rounded-xl border-2 border-ink bg-white">
            <div className={clsx("grid aspect-[16/9] place-items-center border-b-2 border-ink", item.tone)}>
              <span className="grid size-7 place-items-center rounded-full bg-ink">
                <span className="ms-[2px] block size-0 border-y-[5px] border-s-[8px] border-y-transparent border-s-white" />
              </span>
            </div>
            <Lines count={2} className="p-2" />
          </div>
        </div>
      ))}
      <div data-part="box" className="absolute inset-x-[16%] bottom-[8%] h-[34%] rounded-xl border-2 border-ink bg-white">
        <div className="absolute inset-x-0 top-0 h-[28%] rounded-t-[10px] border-b-2 border-ink bg-ink/[0.06]" />
        <Lines count={2} className="absolute inset-x-[10%] bottom-[18%]" />
      </div>
      <span data-part="count" className="absolute end-[10%] bottom-[34%] grid size-12 place-items-center rounded-full border-2 border-ink bg-yellow text-sm font-bold" dir="ltr">
        ×3
      </span>
    </Stage>
  );
}

const bundlesBuild: SceneBuild = (gsap, intro, loop) => {
  intro
    .from(p("item"), {
      x: (index: number) => [-160, 0, 160][index],
      y: (index: number) => [-60, 120, -60][index],
      scale: 0.5,
      autoAlpha: 0,
      stagger: 0.12,
      duration: 0.8,
      ease: "power4.out",
    })
    .from(p("band"), { scaleX: 0, transformOrigin: "0% 50%", duration: 0.5 }, "-=0.25")
    .from(p("bow"), { scale: 0, rotate: -90, ease: "back.out(2.4)" }, "-=0.2")
    .from(p("save"), { scale: 0, rotate: -30, ease: "back.out(3)", duration: 0.45 }, "-=0.2");
  loop
    .to(p("item"), { y: (index: number) => [-8, 6, -6][index], duration: 1.1, yoyo: true, repeat: 1, ease: "sine.inOut", stagger: 0.15 }, 0)
    .to(p("save"), { rotate: 14, duration: 0.18, yoyo: true, repeat: 3, ease: "sine.inOut" }, 1.2)
    .to({}, { duration: 0.6 });
};

function BundlesScene({ color }: { color: BrandColor }) {
  return (
    <Stage color={color} build={bundlesBuild}>
      <div className="absolute inset-x-[10%] top-[18%] bottom-[14%] flex items-center justify-center gap-[4%]">
        <span data-part="item" className="grid aspect-square w-[26%] place-items-center rounded-full border-2 border-ink bg-white">
          <span className="block size-[56%] rounded-full border-2 border-dashed border-ink bg-yellow" />
        </span>
        <span data-part="item" className="w-[30%] overflow-hidden rounded-xl border-2 border-ink bg-white">
          <span className="grid aspect-[16/10] place-items-center border-b-2 border-ink bg-coral">
            <span className="grid size-8 place-items-center rounded-full bg-ink">
              <span className="ms-[2px] block size-0 border-y-[5px] border-s-[8px] border-y-transparent border-s-white" />
            </span>
          </span>
          <Lines count={2} className="p-2" />
        </span>
        <span data-part="item" className="relative w-[26%] rounded-xl rounded-bl-none border-2 border-ink bg-white p-3">
          <span className="mb-2 flex gap-1">
            <span className="block size-3 rounded-full bg-ink" />
            <span className="block size-3 rounded-full bg-lilac ring-2 ring-ink" />
          </span>
          <Lines count={3} />
        </span>
      </div>
      <span data-part="band" className="absolute inset-x-[6%] top-[66%] block h-3 bg-coral ring-2 ring-ink" />
      <span data-part="bow" className="absolute start-1/2 top-[62%] block size-7 -translate-x-1/2 rotate-45 rounded-md border-2 border-ink bg-coral" />
      <span data-part="save" className="absolute end-[6%] top-[8%] grid size-14 place-items-center rounded-full border-2 border-ink bg-yellow text-lg font-bold">
        %
      </span>
    </Stage>
  );
}

const consultationsBuild: SceneBuild = (gsap, intro, loop) => {
  intro
    .from(p("tile"), { y: 40, autoAlpha: 0, stagger: 0.14 })
    .from(p("slot"), { scale: 0, stagger: 0.05, ease: "back.out(2.5)", duration: 0.35 }, "-=0.3")
    .from(p("picked"), { scale: 0, ease: "back.out(3)", duration: 0.4 });
  const talk = (who: string, at: number) =>
    loop.to(
      p(who),
      {
        scaleY: () => gsap.utils.random(0.25, 1),
        transformOrigin: "50% 100%",
        duration: 0.16,
        stagger: 0.03,
        repeat: 9,
        yoyo: true,
        repeatRefresh: true,
        ease: "sine.inOut",
      },
      at,
    );
  talk("bar-a", 0);
  talk("bar-b", 1.9);
  loop.to({}, { duration: 0.2 });
};

function ConsultationsScene({ color }: { color: BrandColor }) {
  const tile = (bar: string, tone: string) => (
    <div data-part="tile" className={clsx(card, "relative h-full w-1/2 overflow-hidden")}>
      <div className={clsx("absolute inset-x-0 top-0 bottom-[24%]", tone)} />
      <Person className="start-[28%] top-[14%] w-[44%]" />
      <div className="absolute inset-x-[30%] bottom-[7%] flex h-[11%] items-end justify-between">
        {[0.5, 0.9, 0.6, 1, 0.4].map((height, index) => (
          <span key={index} data-part={bar} className="block w-[12%] rounded-full bg-ink" style={{ height: `${height * 100}%` }} />
        ))}
      </div>
    </div>
  );
  return (
    <Stage color={color} build={consultationsBuild}>
      <div className="absolute inset-x-[6%] top-[9%] flex h-[56%] gap-[4%]">
        {tile("bar-a", "bg-sky/60")}
        {tile("bar-b", "bg-yellow/70")}
      </div>
      <div className="absolute inset-x-[6%] bottom-[8%] grid h-[22%] grid-cols-6 gap-[2%] rounded-xl border-2 border-ink bg-white p-[2%]">
        {Array.from({ length: 6 }, (_, index) => (
          <span
            key={index}
            data-part={index === 3 ? "picked" : "slot"}
            className={clsx("block rounded-md", index === 3 ? "bg-coral ring-2 ring-ink" : "bg-ink/10")}
          />
        ))}
      </div>
    </Stage>
  );
}

const WAVE = [0.3, 0.55, 0.8, 0.45, 1, 0.7, 0.35, 0.9, 0.6, 0.4, 0.75, 0.5, 0.95, 0.65, 0.3, 0.5];

const podcastBuild: SceneBuild = (gsap, intro, loop) => {
  intro
    .from(p("mic"), { y: 60, autoAlpha: 0, ease: "back.out(1.5)", duration: 0.7 })
    .from(p("wave"), { scaleY: 0, transformOrigin: "50% 50%", stagger: { each: 0.03, from: "center" }, duration: 0.4 }, "-=0.3")
    .from(p("guest"), { scale: 0, stagger: 0.12, ease: "back.out(2.5)", duration: 0.45 }, "-=0.3");
  loop.to(
    p("wave"),
    {
      scaleY: () => gsap.utils.random(0.2, 1.15),
      transformOrigin: "50% 50%",
      duration: 0.22,
      stagger: { each: 0.025, from: "center" },
      repeat: 15,
      yoyo: true,
      repeatRefresh: true,
      ease: "sine.inOut",
    },
    0,
  );
};

function PodcastScene({ color }: { color: BrandColor }) {
  return (
    <Stage color={color} build={podcastBuild}>
      <div data-part="mic" className="absolute start-1/2 top-[10%] flex h-[62%] w-[18%] -translate-x-1/2 flex-col items-center">
        <span className="relative block h-[60%] w-[64%] rounded-full border-2 border-ink bg-white">
          <span className="absolute inset-x-[18%] top-[20%] bottom-[20%] rounded-full bg-[repeating-linear-gradient(0deg,var(--ink)_0_2px,transparent_2px_7px)] opacity-60" />
        </span>
        <span className="-mt-[14%] block h-[18%] w-full rounded-b-full border-2 border-t-0 border-ink" />
        <span className="block h-[14%] w-[6%] bg-ink" />
        <span className="block h-[6%] w-[60%] rounded-full bg-ink" />
      </div>
      <div className="absolute inset-x-[8%] bottom-[9%] flex h-[16%] items-center justify-between">
        {WAVE.map((height, index) => (
          <span key={index} data-part="wave" className="block w-[3.5%] rounded-full bg-ink" style={{ height: `${height * 100}%` }} />
        ))}
      </div>
      <span data-part="guest" className="absolute start-[10%] top-[18%] grid size-16 place-items-center overflow-hidden rounded-full border-2 border-ink bg-yellow">
        <Person className="start-[18%] top-[22%] w-[64%]" />
      </span>
      <span data-part="guest" className="absolute end-[10%] top-[18%] grid size-16 place-items-center overflow-hidden rounded-full border-2 border-ink bg-teal">
        <Person className="start-[18%] top-[22%] w-[64%]" />
      </span>
    </Stage>
  );
}

const CHART = [0.45, 0.65, 0.55, 0.8, 0.95];

const businessBuild: SceneBuild = (gsap, intro, loop) => {
  intro
    .from(p("board"), { y: 40, autoAlpha: 0 })
    .from(p("member"), { x: -24, autoAlpha: 0, stagger: 0.08 }, "-=0.3")
    .from(p("meter"), { scaleX: 0, transformOrigin: "0% 50%", stagger: 0.08, duration: 0.7 }, "<0.1")
    .from(p("col"), { scaleY: 0, transformOrigin: "50% 100%", stagger: 0.08, duration: 0.7, ease: "power4.out" }, "-=0.6");
  loop
    .to(p("col"), {
      scaleY: () => gsap.utils.random(0.55, 1.05),
      transformOrigin: "50% 100%",
      duration: 0.8,
      stagger: 0.06,
      ease: "power2.inOut",
      repeat: 3,
      yoyo: true,
      repeatRefresh: true,
    }, 0)
    .to(p("meter"), { scaleX: 1.12, transformOrigin: "0% 50%", duration: 0.8, stagger: 0.2, yoyo: true, repeat: 1, ease: "sine.inOut" }, 0.4);
};

function BusinessScene({ color }: { color: BrandColor }) {
  const members = [
    { tone: "bg-coral", width: "78%" },
    { tone: "bg-yellow", width: "56%" },
    { tone: "bg-lilac", width: "68%" },
  ];
  return (
    <Stage color={color} build={businessBuild}>
      <div data-part="board" className={clsx(card, "inset-[8%] flex gap-[5%] p-[4%]")}>
        <div className="flex w-1/2 flex-col justify-around">
          {members.map((member) => (
            <div key={member.tone} data-part="member" className="flex items-center gap-2">
              <span className={clsx("block size-7 shrink-0 rounded-full border-2 border-ink", member.tone)} />
              <span className="block h-2 flex-1 overflow-hidden rounded-full bg-ink/10">
                <span data-part="meter" className="block h-full rounded-full bg-ink" style={{ width: member.width }} />
              </span>
            </div>
          ))}
        </div>
        <div className="flex w-1/2 items-end justify-between border-s-2 border-b-2 border-ink/15 ps-[4%]">
          {CHART.map((height, index) => (
            <span key={index} data-part="col" className={clsx("block w-[14%] rounded-t-md border-2 border-b-0 border-ink", index === CHART.length - 1 ? "bg-coral" : "bg-teal")} style={{ height: `${height * 100}%` }} />
          ))}
        </div>
      </div>
    </Stage>
  );
}

const fallbackBuild: SceneBuild = (gsap, intro, loop) => {
  intro.from(p("cell"), { scale: 0, stagger: { each: 0.04, grid: "auto", from: "center" }, ease: "back.out(2)", duration: 0.4 });
  loop.to(p("cell"), { scale: 0.8, duration: 0.5, yoyo: true, repeat: 1, stagger: { each: 0.06, grid: "auto", from: "random" } });
};

/** Any offering without its own scene: a neutral grid of tiles in its colour. */
function FallbackScene({ color }: { color: BrandColor }) {
  return (
    <Stage color={color} build={fallbackBuild}>
      <div className="absolute inset-[12%] grid grid-cols-4 grid-rows-3 gap-3">
        {Array.from({ length: 12 }, (_, index) => (
          <span key={index} data-part="cell" className={clsx("block rounded-lg border-2 border-ink", index % 5 === 0 ? "bg-ink" : "bg-white")} />
        ))}
      </div>
    </Stage>
  );
}

const labsBuild: SceneBuild = (gsap, intro, loop) => {
  intro
    .from(p("sim"), { y: 40, autoAlpha: 0 })
    .from(p("incoming"), { x: -24, autoAlpha: 0 }, "-=0.3")
    .from(p("reply"), { x: 24, autoAlpha: 0 }, "-=0.3")
    .from(p("choice"), { y: 16, autoAlpha: 0, stagger: 0.08 }, "-=0.35")
    .from(p("picked"), { scale: 0.8, duration: 0.35, ease: "back.out(3)" }, "-=0.2")
    .from(p("observer"), { x: 30, autoAlpha: 0 }, "<-0.3")
    .from(p("skill"), { scaleX: 0, transformOrigin: "0% 50%", stagger: 0.1, duration: 0.6 }, "-=0.3")
    .from(p("score"), { scale: 0, rotate: -40, ease: "back.out(2.4)", duration: 0.5 }, "<");
  loop
    .fromTo(p("typing"), { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.3 }, 0.3)
    .to(p("typing-dot"), { y: -4, duration: 0.22, stagger: 0.1, yoyo: true, repeat: 5, ease: "sine.inOut" }, 0.4)
    .to(p("typing"), { autoAlpha: 0, duration: 0.25 }, 2)
    .to(p("picked"), { scale: 1.06, duration: 0.2, yoyo: true, repeat: 1 }, 2.2)
    .fromTo(p("skill"), { scaleX: 0.3 }, { scaleX: 1, transformOrigin: "0% 50%", duration: 0.9, stagger: 0.1, ease: "power2.out" }, 2.4)
    .to(p("score"), { scale: 1.15, duration: 0.2, yoyo: true, repeat: 1 }, 3.2)
    .to({}, { duration: 0.6 });
};

function LabsScene({ color }: { color: BrandColor }) {
  const skills = [
    { tone: "bg-coral", width: "82%" },
    { tone: "bg-yellow", width: "64%" },
    { tone: "bg-purple", width: "74%" },
  ];
  return (
    <Stage color={color} build={labsBuild}>
      <div data-part="sim" className={clsx(card, "inset-y-[9%] start-[6%] end-[38%] flex flex-col gap-[6%] overflow-hidden p-[4%]")}>
        <div data-part="incoming" className="flex items-end gap-2">
          <span className="block size-7 shrink-0 rounded-full border-2 border-ink bg-yellow" />
          <span className="block flex-1 rounded-lg rounded-bl-none bg-ink/[0.07] p-2">
            <Lines count={2} />
          </span>
        </div>
        <span data-part="reply" className="block w-3/4 self-end rounded-lg rounded-br-none bg-ink p-2">
          <span className="mb-1.5 block h-1.5 w-full rounded-full bg-white/50" />
          <span className="block h-1.5 w-1/2 rounded-full bg-white/50" />
        </span>
        <span data-part="typing" className="flex w-fit items-center gap-1 rounded-full bg-ink/[0.07] px-3 py-2">
          {[0, 1, 2].map((dot) => (
            <span key={dot} data-part="typing-dot" className="block size-1.5 rounded-full bg-ink/60" />
          ))}
        </span>
        <div className="mt-auto flex flex-col gap-2">
          {[0, 1, 2].map((index) => (
            <span
              key={index}
              data-part={index === 1 ? "picked" : "choice"}
              className={clsx(
                "flex items-center gap-2 rounded-lg border-2 px-2 py-1.5",
                index === 1 ? "border-ink bg-coral" : "border-ink/20 bg-white",
              )}
            >
              <span className={clsx("block size-3 shrink-0 rounded-full border-2", index === 1 ? "border-ink bg-ink" : "border-ink/30")} />
              <Lines count={1} className="flex-1" />
            </span>
          ))}
        </div>
      </div>
      <div data-part="observer" className={clsx(card, "inset-y-[9%] end-[6%] flex w-[28%] flex-col items-center justify-between p-[3%]")}>
        <span data-part="score" className="grid aspect-square w-[62%] place-items-center rounded-full border-[5px] border-ink border-t-coral border-r-coral bg-white text-lg font-bold tabular-nums">
          86
        </span>
        <div className="flex w-full flex-col gap-2">
          {skills.map((skill) => (
            <span key={skill.tone} className="block h-2 w-full overflow-hidden rounded-full bg-ink/10">
              <span data-part="skill" className={clsx("block h-full rounded-full", skill.tone)} style={{ width: skill.width }} />
            </span>
          ))}
        </div>
      </div>
    </Stage>
  );
}

const masteryAiBuild: SceneBuild = (gsap, intro, loop) => {
  intro
    .from(p("chat"), { y: 40, autoAlpha: 0 })
    .from(p("question"), { x: 24, autoAlpha: 0 }, "-=0.3")
    .from(p("answer"), { y: 14, autoAlpha: 0 }, "-=0.3")
    .from(p("answer-line"), { scaleX: 0, transformOrigin: "0% 50%", stagger: 0.1, duration: 0.4, ease: "none" }, "-=0.3")
    .from(p("cite"), { scale: 0, ease: "back.out(3)", duration: 0.4 }, "-=0.1")
    .from(p("hub"), { scale: 0, ease: "back.out(2.4)", duration: 0.45 }, "<-0.2")
    .from(p("edge"), { strokeDashoffset: 1, duration: 0.4, stagger: 0.06, ease: "power2.out" }, "-=0.2")
    .from(p("leaf"), { scale: 0, stagger: 0.06, ease: "back.out(2.6)", duration: 0.4 }, "-=0.3")
    .from(p("flash"), { y: 30, rotate: 8, autoAlpha: 0, duration: 0.5 }, "-=0.3")
    .from(p("composer"), { y: 12, autoAlpha: 0 }, "<");
  loop
    .to(p("caret"), { autoAlpha: 0, duration: 0.01, repeat: 7, yoyo: true, repeatDelay: 0.45 }, 0)
    .to(p("spark"), { rotate: 90, scale: 1.25, duration: 0.5, yoyo: true, repeat: 1, ease: "sine.inOut" }, 0.3)
    .to(p("flash"), { rotateY: 180, duration: 0.6, ease: "power2.inOut" }, 1)
    .to(p("flash"), { rotateY: 360, duration: 0.6, ease: "power2.inOut" }, 2.4)
    .set(p("flash"), { rotateY: 0 })
    .to(p("leaf"), { scale: 1.15, duration: 0.2, yoyo: true, repeat: 1, stagger: 0.15 }, 3.2)
    .to({}, { duration: 0.5 });
};

function MasteryAiScene({ color }: { color: BrandColor }) {
  const leaves = [
    { x: 18, y: 18, tone: "bg-coral" },
    { x: 82, y: 22, tone: "bg-yellow" },
    { x: 50, y: 88, tone: "bg-green" },
  ];
  return (
    <Stage color={color} build={masteryAiBuild}>
      <div data-part="chat" className={clsx(card, "inset-y-[9%] start-[6%] flex w-[50%] flex-col gap-[6%] p-[4%]")}>
        <span data-part="question" className="block w-3/4 self-end rounded-lg rounded-br-none bg-ink p-2">
          <span className="block h-1.5 w-full rounded-full bg-white/50" />
        </span>
        <div data-part="answer" className="flex flex-col gap-2 rounded-lg rounded-bl-none bg-ink/[0.07] p-2">
          <span data-part="spark" className="grid size-6 place-items-center rounded-md bg-purple text-white">
            <Sparkles className="size-3.5" />
          </span>
          {["w-full", "w-11/12", "w-3/5"].map((width) => (
            <span key={width} data-part="answer-line" className={clsx("block h-1.5 rounded-full bg-ink/25", width)} />
          ))}
          <span data-part="cite" className="flex w-fit items-center gap-1.5 rounded-full border-2 border-ink bg-coral px-2 py-0.5 text-[0.65rem] font-bold tabular-nums">
            <span className="block size-0 border-y-[4px] border-s-[6px] border-y-transparent border-s-ink" />
            12:04
          </span>
        </div>
        <div data-part="composer" className="mt-auto flex items-center gap-2 rounded-lg border-2 border-ink/20 p-1.5 ps-2.5">
          <span data-part="caret" className="block h-3.5 w-0.5 bg-ink" />
          <span className="block h-1.5 flex-1 rounded-full bg-ink/15" />
          <span className="grid size-6 place-items-center rounded-md bg-ink">
            <span className="block size-0 border-x-[4px] border-b-[6px] border-x-transparent border-b-white" />
          </span>
        </div>
      </div>
      <div className="absolute end-[6%] top-[9%] h-[52%] w-[34%]">
        <svg className="absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
          {leaves.map((leaf) => (
            <line
              key={leaf.tone}
              data-part="edge"
              x1="50"
              y1="50"
              x2={leaf.x}
              y2={leaf.y}
              pathLength={1}
              strokeDasharray="1"
              className="stroke-ink"
              strokeWidth="1.5"
            />
          ))}
        </svg>
        <span data-part="hub" className="absolute start-1/2 top-1/2 block h-[26%] w-[46%] -translate-x-1/2 -translate-y-1/2 rounded-lg border-2 border-ink bg-white" />
        {leaves.map((leaf) => (
          <span
            key={leaf.tone}
            data-part="leaf"
            className={clsx("absolute block h-[18%] w-[30%] -translate-x-1/2 -translate-y-1/2 rounded-md border-2 border-ink", leaf.tone)}
            style={{ left: `${leaf.x}%`, top: `${leaf.y}%` }}
          />
        ))}
      </div>
      <div className="absolute end-[9%] bottom-[9%] h-[25%] w-[28%] [perspective:600px]">
        <span data-part="flash" className="grid size-full place-items-center rounded-xl border-2 border-ink bg-yellow">
          <span className="text-2xl font-bold">?</span>
        </span>
      </div>
    </Stage>
  );
}

const SCENES: Partial<Record<OfferingId, (props: { color: BrandColor }) => ReactNode>> = {
  courses: CoursesScene,
  diplomas: DiplomasScene,
  live: LiveScene,
  labs: LabsScene,
  "mastery-ai": MasteryAiScene,
  packages: PackagesScene,
  bundles: BundlesScene,
  consultations: ConsultationsScene,
  podcast: PodcastScene,
  business: BusinessScene,
};

/** The animated picture beside an offering. Add a scene to `SCENES` for a new offering; until then it gets the fallback. */
export function OfferingVisual({ id, color }: { id: OfferingId; color: BrandColor }) {
  const Scene = SCENES[id] ?? FallbackScene;
  return <Scene color={color} />;
}
