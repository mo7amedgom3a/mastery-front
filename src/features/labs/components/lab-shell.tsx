"use client";

import { ArrowRight, Timer } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { ScrollArrows } from "@/components/ui/scroll-arrows";
import { cn } from "@/lib/cn";

import { clock } from "../model/scoring";
import type { LabDefinition } from "../model/types";

type LabFrame = Pick<LabDefinition, "title" | "categoryName" | "phases">;
import { valueDir } from "./bits";

/** How much of the lab frame shows. An app lab chooses; every other lab gets the full frame. */
export type LabChrome = "full" | "minimal" | "none";

/**
 * The lab frame: back link, title, phase stepper, elapsed timer and an objectives HUD.
 * `chrome="minimal"` keeps one thin bar (back, title, timer); `chrome="none"` leaves the whole
 * width to the lab's own UI.
 */
export function LabShell({
  lab,
  step,
  hud,
  chrome = "full",
  children,
}: {
  lab: LabFrame;
  /** 0 = briefing, 1..n = lab phases, n+1 = debrief. */
  step: number;
  hud?: ReactNode;
  chrome?: LabChrome;
  children: ReactNode;
}) {
  const steps = ["الإحاطة", ...lab.phases, "التقييم"];
  const running = step > 0 && step < steps.length - 1;
  const [seconds, setSeconds] = useState(0);

  // A new phase replaces the working area: bring its top into view.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  if (chrome === "none") {
    return (
      <div className="flex min-w-0 flex-col gap-4 px-2 py-2 md:px-4 md:py-3" data-lab-chrome="none">
        <h1 className="sr-only">{lab.title}</h1>
        {children}
      </div>
    );
  }

  if (chrome === "minimal") {
    return (
      <div className="ma-container flex flex-col gap-4 py-4 md:py-5" data-lab-chrome="minimal">
        <header className="flex items-center gap-3">
          <AppLink href={routes.labs} aria-label="كل المختبرات" className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-line text-fg-muted hover:text-fg">
            <ArrowRight className="size-4" aria-hidden />
          </AppLink>
          <h1 className="m-0 min-w-0 flex-1 truncate text-base leading-7 font-bold md:text-lg">{lab.title}</h1>
          <span className="inline-flex shrink-0 items-center gap-1.5 text-sm text-fg-muted tabular-nums" aria-label="الوقت المنقضي">
            <Timer className="size-4" aria-hidden />
            {clock(seconds)}
          </span>
        </header>
        <div className="flex min-w-0 flex-col gap-6">{children}</div>
      </div>
    );
  }

  return (
    <div className="ma-container flex flex-col gap-6 py-8 md:py-10">
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <AppLink href={routes.labs} className="inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg">
            <ArrowRight className="size-4" aria-hidden />
            كل المختبرات
          </AppLink>
          <span className="inline-flex items-center gap-1.5 text-sm text-fg-muted tabular-nums" aria-label="الوقت المنقضي">
            <Timer className="size-4" aria-hidden />
            {clock(seconds)}
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <p className="m-0 text-[13px] font-semibold text-fg-muted">
            {lab.categoryName} · مختبر عملي
          </p>
          <h1 className="m-0 text-2xl leading-[1.4] font-bold md:text-3xl">{lab.title}</h1>
        </div>
        <ScrollArrows>
        <ol className="m-0 flex list-none gap-1.5 overflow-x-auto p-0" aria-label="مراحل المختبر">
          {steps.map((label, index) => (
            <li
              key={`${index}-${label}`}
              aria-current={index === step ? "step" : undefined}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-full border px-3 py-1 text-[13px] leading-5",
                index === step
                  ? "border-accent bg-accent font-semibold text-on-accent"
                  : index < step
                    ? "border-line bg-surface-alt text-fg"
                    : "border-line text-fg-muted",
              )}
            >
              <span className="tabular-nums">{index + 1}</span>
              {label}
            </li>
          ))}
        </ol>
        </ScrollArrows>
      </header>
      {hud ? <div className="z-10 md:sticky md:top-[calc(var(--header-h)+8px)]">{hud}</div> : null}
      <div className="flex min-w-0 flex-col gap-6">{children}</div>
    </div>
  );
}

/** Compact objectives strip shown above the working area. */
export function ObjectivesHud({ items }: { items: { label: string; value: ReactNode; done?: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-2 rounded-panel border border-line bg-surface/95 p-3 backdrop-blur">
      {items.map((item) => (
        <div
          key={item.label}
          className={cn(
            "flex min-w-0 items-center gap-2 rounded-photo border px-3 py-1.5 text-[13px] leading-5",
            item.done ? "border-green text-fg" : "border-line text-fg-muted",
          )}
        >
          <span>{item.label}</span>
          <span dir={valueDir(item.value)} className="font-bold text-fg tabular-nums">{item.value}</span>
        </div>
      ))}
    </div>
  );
}
