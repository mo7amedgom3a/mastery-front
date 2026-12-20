"use client";

import { clsx } from "clsx";
import { useReducedMotion } from "motion/react";
import Image from "next/image";
import { useEffect, useRef } from "react";

import { loadGsapCore } from "@/components/motion/gsap";

import { studioLineup } from "../content/experts";

type Person = { id: string; width: number; height: number; className: string };

const DIR = "/landing/business-experts";

/** Back row: smaller and dimmed, standing behind the two leads (positions are LTR, see `dir`). */
const backRow: readonly Person[] = [
  // Same rendered height for all four (widths follow each cut-out's aspect), heads spaced so each
  // shows between or beside the two leads: centres at 12%, 37%, 63% and 88%.
  { id: "zaid-alyaish", width: 545, height: 640, className: "left-[0%] w-[25%]" },
  { id: "mohamed-fadda", width: 692, height: 640, className: "left-[21%] w-[31.5%]" },
  { id: "ibrahim-salama", width: 543, height: 640, className: "left-[50.5%] w-[25%]" },
  { id: "amr-alnajjar", width: 596, height: 640, className: "left-[72.5%] w-[27%]" },
];

/** Front: Thabet Hegazy and Sahl Mahdi, full height. */
const frontRow: readonly Person[] = [
  { id: "sahl-mahdi", width: 513, height: 640, className: "left-[47%] w-[42%]" },
  { id: "thabet-hegazy", width: 466, height: 640, className: "left-[11%] w-[39%]" },
];

/** Already in the picture as cut-outs. */
const SHOWN = new Set(["thabet-hegazy", "sahl-mahdi", "ibrahim-salama", "amr-alnajjar", "mohamed-fadda", "zaid-alyaish"]);

/** Small studio portraits of the rest of the line-up (256 px files next to the 480 px ones). */
const crowd = studioLineup
  .filter((expert) => !SHOWN.has(expert.id))
  .map((expert) => ({ id: expert.id, src: expert.image.replace(/-480\.webp$/, "-256.webp") }));

/**
 * Two arcs over the disc, outer then inner: `count` avatars spread from `from`° to `to`° around
 * (50%, 60%). The vertical radius is scaled by the box's 6:5 aspect so the arcs stay round.
 */
function arc(count: number, radius: number, from: number, to: number) {
  return Array.from({ length: count }, (_, index) => {
    const angle = ((from + ((to - from) * index) / Math.max(1, count - 1)) * Math.PI) / 180;
    return { left: 50 + radius * Math.cos(angle), top: 60 - radius * 1.2 * Math.sin(angle) };
  });
}

const OUTER = 11;
const crowdSpots = [...arc(OUTER, 46, 152, 28), ...arc(Math.max(0, crowd.length - OUTER), 33, 142, 38)];

/**
 * Mastery experts as one group picture for the companies band: Dr. Thabet Hegazy and Dr. Sahl Mahdi
 * in front, four more experts behind them. The cut-outs (public/landing/business-experts, made from
 * the flat-colour portraits in public/business/sales/experts) are layered in CSS; behind them sit
 * small round avatars of the rest of the line-up on two arcs, then a coral disc, and the waists
 * fade into the section. GSAP raises the back row, then the two leads,
 * the first time the picture is in view. The markup is the final picture, so it is complete
 * without JS and under reduced motion.
 */
export function BusinessExpertsGroup({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const node = ref.current;
    if (!node || reduce) return;
    let cancelled = false;
    let revert = () => {};
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        void loadGsapCore().then((gsap) => {
          if (cancelled) return;
          const ctx = gsap.context(() => {
            gsap
              .timeline({ defaults: { ease: "power3.out" } })
              .from("[data-part='disc']", { scale: 0.6, autoAlpha: 0, duration: 0.9 })
              .from("[data-part='avatar']", { scale: 0, autoAlpha: 0, duration: 0.45, ease: "back.out(2.2)", stagger: { each: 0.035, from: "center" } }, 0.15)
              .from("[data-part='back']", { y: 60, autoAlpha: 0, duration: 0.8, stagger: 0.08 }, 0.1)
              .from("[data-part='front']", { y: 90, autoAlpha: 0, duration: 0.9, stagger: 0.12 }, 0.35)
              .from("[data-part='chip']", { y: 16, autoAlpha: 0, scale: 0.9, duration: 0.5, stagger: 0.12, ease: "back.out(2)" }, 0.9);
          }, node);
          revert = () => ctx.revert();
        });
      },
      { threshold: 0.3 },
    );
    observer.observe(node);
    return () => {
      cancelled = true;
      observer.disconnect();
      revert();
    };
  }, [reduce]);

  const person = (item: Person, row: "back" | "front") => (
    <Image
      key={item.id}
      data-part={row}
      src={`${DIR}/${item.id}.webp`}
      alt=""
      width={item.width}
      height={item.height}
      sizes="(min-width: 900px) 260px, 40vw"
      className={clsx(
        "absolute h-auto select-none",
        row === "back"
          ? "bottom-[38%] z-10 brightness-[0.82] saturate-[0.85] [mask-image:linear-gradient(to_bottom,#000_55%,transparent_95%)]"
          : "bottom-0 z-20 drop-shadow-[0_24px_40px_rgba(0,0,0,0.45)]",
        item.className,
      )}
    />
  );

  return (
    <div
      ref={ref}
      role="img"
      aria-label="د. ثابت حجازي ود. سهل مهدي ومعهما نخبة من خبراء ماستري"
      dir="ltr"
      className={clsx("relative isolate aspect-[6/5] w-full overflow-x-clip", className)}
    >
      <span data-part="disc" aria-hidden="true" className="absolute top-[6%] left-1/2 aspect-square w-[78%] -translate-x-1/2 rounded-full bg-accent" />
      <span aria-hidden="true" className="absolute top-[14%] left-1/2 aspect-square w-[62%] -translate-x-1/2 rounded-full border-2 border-dashed border-ink/25" />
      {crowd.slice(0, crowdSpots.length).map((expert, index) => {
        const spot = crowdSpots[index];
        const inner = index >= OUTER;
        return (
          <span
            key={expert.id}
            data-part="avatar"
            aria-hidden="true"
            className={clsx(
              "absolute z-[5] aspect-square -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full border-2 border-surface-alt bg-surface shadow-md",
              inner ? "w-[8%] brightness-90" : "w-[9%]",
            )}
            style={{ left: `${spot.left}%`, top: `${spot.top}%` }}
          >
            <Image src={expert.src} alt="" width={256} height={256} sizes="64px" className="size-full object-cover" />
          </span>
        );
      })}
      {backRow.map((item) => person(item, "back"))}
      {frontRow.map((item) => person(item, "front"))}
      {/* The cut-outs end at the waist: fade them into the section. */}
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 z-30 h-[22%] bg-gradient-to-t from-surface-alt via-surface-alt/80 to-transparent" />
      <span data-part="chip" aria-hidden="true" dir="rtl" className="absolute right-[3%] bottom-[9%] z-40 rounded-full border border-line bg-surface/90 px-4 py-2 text-sm font-bold shadow-lg backdrop-blur">
        خبراء ممارسون في مجالاتهم
      </span>
      <span data-part="chip" aria-hidden="true" dir="rtl" className="absolute bottom-[9%] left-[3%] z-40 inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-bold text-on-accent shadow-lg">
        برامج مصمّمة لفريقك
      </span>
    </div>
  );
}
