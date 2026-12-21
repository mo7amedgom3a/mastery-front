"use client";

import { clsx } from "clsx";
import { Award, Check } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { PanelInView } from "@/components/motion/autoplay-tabs";
import { brandBg, type BrandColor } from "@/components/ui/brand-colors";

import { card, p, Stage, type SceneBuild } from "../sections/offering-visuals";

export type DeckExpert = { id: string; name: string; field: string; src: string; color: BrandColor };

const TEAM = [
  { name: "المبيعات", tone: "bg-coral", width: "82%" },
  { name: "الموارد البشرية", tone: "bg-yellow", width: "64%" },
  { name: "التسويق", tone: "bg-lilac", width: "73%" },
];
const CHART = [0.4, 0.58, 0.5, 0.74, 0.92];

/** Seconds each expert card holds the front of the deck in the idle loop. */
const HOLD = 2.4;

const businessCardsBuild: SceneBuild = (gsap, intro, loop) => {
  const deck = gsap.utils.toArray<HTMLElement>(p("expert"));
  // Only the first card shows; the rest wait behind it. Hidden cards would lazy-load their photo
  // only when dealt (a blank flash), so fetch them all now that the scene is on screen.
  gsap.set(deck.slice(1), { autoAlpha: 0 });
  deck.forEach((node) => node.querySelector("img")?.setAttribute("loading", "eager"));

  intro
    .from(p("board"), { y: 40, autoAlpha: 0, rotate: -2 })
    .from(p("deck"), { x: 40, autoAlpha: 0, rotate: 6 }, "-=0.4")
    .from(p("member"), { x: -20, autoAlpha: 0, stagger: 0.08 }, "-=0.3")
    .from(p("meter"), { scaleX: 0, transformOrigin: "0% 50%", stagger: 0.08, duration: 0.7 }, "<0.1")
    .from(p("col"), { scaleY: 0, transformOrigin: "50% 100%", stagger: 0.07, duration: 0.6, ease: "power4.out" }, "-=0.5")
    .from(p("report"), { y: 30, autoAlpha: 0 }, "-=0.4")
    .from(p("ring"), { strokeDashoffset: 100, duration: 1, ease: "power2.inOut" }, "-=0.3")
    .from(p("cert"), { y: 30, autoAlpha: 0, rotate: 3 }, "-=0.8")
    .from(p("stamp"), { scale: 0, rotate: -40, ease: "back.out(2.6)", duration: 0.5 }, "-=0.2");

  // Deck: the front card slides out to the side and the next one rises in, all the way round.
  deck.forEach((node, index) => {
    const next = deck[(index + 1) % deck.length];
    const at = index * HOLD + HOLD - 0.5;
    loop
      .to(node, { x: -30, rotate: -8, autoAlpha: 0, duration: 0.5, ease: "power2.in" }, at)
      .fromTo(next, { x: 30, y: 12, rotate: 6, autoAlpha: 0 }, { x: 0, y: 0, rotate: 0, autoAlpha: 1, duration: 0.55, ease: "back.out(1.6)" }, at + 0.25)
      .set(node, { x: 0, rotate: 0 }, at + 0.6);
  });
  const length = deck.length * HOLD;
  loop
    .to(p("col"), {
      scaleY: () => gsap.utils.random(0.6, 1.05),
      transformOrigin: "50% 100%",
      duration: 0.9,
      stagger: 0.06,
      ease: "power2.inOut",
      yoyo: true,
      repeat: 1,
      repeatRefresh: true,
    }, 0.3)
    .to(p("meter"), { scaleX: 1.1, transformOrigin: "0% 50%", duration: 0.8, stagger: 0.2, yoyo: true, repeat: 1, ease: "sine.inOut" }, 1)
    .to(p("stamp"), { scale: 1.15, duration: 0.35, yoyo: true, repeat: 1, ease: "sine.inOut" }, 2)
    .to(p("deck-shadow"), { x: 4, y: 4, duration: HOLD / 2, yoyo: true, repeat: 1, ease: "sine.inOut" }, 0)
    // Pad the loop to a whole trip round the deck so it restarts on the first card.
    .set({}, {}, length);
};

/**
 * The companies band's picture, in the «كل طرق التعلّم» scene style (offering-visuals): a team
 * dashboard, a monthly report and a completion certificate as flat cards on a brand-colour stage,
 * beside a deck of real expert cards that deals one expert after another. It plays while on screen
 * and holds still while hovered. Decorative (aria-hidden by the Stage); the markup is the final
 * picture, so it is complete without JS and under reduced motion.
 */
export function BusinessCardsScene({ experts, color = "teal", className }: { experts: readonly DeckExpert[]; color?: BrandColor; className?: string }) {
  const [hovered, setHovered] = useState(false);
  return (
    <PanelInView paused={hovered} className={className}>
      <div onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}>
        <Stage color={color} build={businessCardsBuild}>
          {/* Team dashboard */}
          <div data-part="board" className={clsx(card, "start-[5%] top-[6%] flex h-[54%] w-[58%] flex-col gap-[6%] p-[4%]")}>
            <div dir="rtl" className="flex items-center justify-between">
              <span className="text-[0.7rem] font-bold md:text-sm">تقدّم فريقك</span>
              <span className="rounded-full bg-ink px-1.5 py-px text-[0.55rem] leading-4 font-bold text-white md:px-2 md:py-0.5 md:text-xs">٣ أقسام</span>
            </div>
            <div className="flex min-h-0 flex-1 gap-[6%]">
              <div className="flex w-[55%] flex-col justify-around">
                {TEAM.map((member) => (
                  <div key={member.name} data-part="member" className="flex flex-col gap-1">
                    <span dir="rtl" className="truncate text-[0.7rem] font-bold text-ink/70 max-md:hidden">{member.name}</span>
                    <span className="flex items-center gap-1.5">
                      <span className={clsx("block size-3.5 shrink-0 rounded-full border-2 border-ink md:size-5", member.tone)} />
                      <span className="block h-2 flex-1 overflow-hidden rounded-full bg-ink/10">
                        <span data-part="meter" className="block h-full rounded-full bg-ink" style={{ width: member.width }} />
                      </span>
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex w-[45%] items-end justify-between border-s-2 border-b-2 border-ink/15 ps-[5%]">
                {CHART.map((height, index) => (
                  <span
                    key={index}
                    data-part="col"
                    className={clsx("block w-[15%] rounded-t-md border-2 border-b-0 border-ink", index === CHART.length - 1 ? "bg-coral" : "bg-yellow")}
                    style={{ height: `${height * 100}%` }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Expert deck */}
          <div data-part="deck" className="absolute end-[5%] top-[6%] h-[62%] w-[29%]">
            <span data-part="deck-shadow" className="absolute inset-0 translate-x-2 translate-y-2 rounded-xl border-2 border-ink bg-ink/80" />
            <span className="absolute inset-0 translate-x-1 translate-y-1 rounded-xl border-2 border-ink bg-white" />
            {experts.map((expert) => (
              <div key={expert.id} data-part="expert" className={clsx(card, "inset-0 flex flex-col overflow-hidden")}>
                <div className={clsx("relative min-h-0 flex-1 border-b-2 border-ink", brandBg[expert.color])}>
                  <Image src={expert.src} alt="" fill sizes="180px" unoptimized className="object-cover object-top" />
                </div>
                <div dir="rtl" className="flex flex-col gap-0.5 px-[8%] py-[6%]">
                  <span className="truncate text-[0.6rem] font-bold md:text-xs">{expert.name}</span>
                  <span className="truncate text-[0.5rem] text-ink/60 md:text-[0.65rem]">{expert.field}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Monthly report */}
          <div data-part="report" className={clsx(card, "start-[5%] bottom-[6%] flex h-[28%] w-[34%] items-center gap-[8%] p-[3.5%]")}>
            <span className="relative block aspect-square h-full shrink-0">
              <svg viewBox="0 0 36 36" className="size-full -rotate-90">
                <circle cx="18" cy="18" r="15.9" fill="none" strokeWidth="4" className="stroke-ink/10" />
                <circle data-part="ring" cx="18" cy="18" r="15.9" fill="none" strokeWidth="4" strokeLinecap="round" pathLength={100} strokeDasharray="100" strokeDashoffset="8" className="stroke-coral" />
              </svg>
              <span className="absolute inset-0 grid place-items-center text-[0.55rem] font-bold md:text-xs">92%</span>
            </span>
            <span dir="rtl" className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="truncate text-[0.6rem] font-bold md:text-xs">تقرير الشهر</span>
              <span className="block h-1.5 w-full rounded-full bg-ink/20" />
              <span className="block h-1.5 w-3/5 rounded-full bg-ink/20" />
            </span>
          </div>

          {/* Completion certificate */}
          <div data-part="cert" className={clsx(card, "start-[43%] bottom-[6%] flex h-[24%] w-[52%] items-center gap-[5%] bg-cream p-[3.5%]")}>
            <span className="grid aspect-square h-[80%] shrink-0 place-items-center rounded-lg border-2 border-ink bg-yellow">
              <Award className="size-1/2" strokeWidth={2.4} />
            </span>
            <span dir="rtl" className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="truncate text-[0.6rem] font-bold md:text-xs">شهادة إتمام</span>
              <span className="block h-1.5 w-full rounded-full bg-ink/20" />
            </span>
            <span data-part="stamp" className="grid aspect-square h-[60%] shrink-0 place-items-center rounded-full border-2 border-ink bg-green">
              <Check className="size-1/2" strokeWidth={3.2} />
            </span>
          </div>
        </Stage>
      </div>
    </PanelInView>
  );
}
