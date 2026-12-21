"use client";

// clsx, not cn(): no class conflicts to merge here, and it keeps tailwind-merge out of the client bundle.
import { clsx as cn } from "clsx";
import { Pause, Play } from "lucide-react";
import { motion } from "motion/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { loadGsapCore } from "./gsap";

export type AutoplayTab = {
  id: string;
  label: string;
};

type AutoplayTabsProps = {
  /** Prefix for tab/panel ids (must be unique on the page). */
  idPrefix: string;
  label: string;
  tabs: readonly AutoplayTab[];
  /**
   * Server-rendered panels, same order as `tabs`. All are in the HTML; inactive ones are `inert`.
   * Children marked `data-tab-animate` get a staggered GSAP entrance on every tab change.
   */
  panels: readonly ReactNode[];
  intervalMs?: number;
  /** Show an explicit pause/resume control for the auto-advance (WCAG 2.2.2). */
  pauseable?: boolean;
  className?: string;
};

export type TabPanelState = {
  /** This panel is the selected one. */
  active: boolean;
  /** The tabs are on screen and the browser tab is visible. */
  visible: boolean;
  /** The visitor paused the auto-advance; looping decoration should hold still too. */
  paused: boolean;
};

const TabPanelContext = createContext<TabPanelState>({ active: true, visible: true, paused: false });

/** State of the tab panel a component sits in (for scenes that animate when their panel is shown). */
export function useTabPanel(): TabPanelState {
  return useContext(TabPanelContext);
}

/**
 * Scene state outside the tabs: a lone scene (useTabPanel consumer) that plays while it is on
 * screen and the browser tab is visible, and holds its idle loop while `paused`.
 */
export function PanelInView({ paused = false, className, children }: { paused?: boolean; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [pageHidden, setPageHidden] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.25 });
    observer.observe(node);
    const onVisibility = () => setPageHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  return (
    <div ref={ref} className={className}>
      <TabPanelContext.Provider value={{ active: true, visible: inView && !pageHidden, paused }}>{children}</TabPanelContext.Provider>
    </div>
  );
}

/**
 * Timed tabs (ARIA tabs pattern): a single-row tab bar over a stage. The bar scrolls sideways when
 * the tabs don't fit, so adding a tab never makes the section taller; every panel sits in the same
 * grid cell, so the stage is as tall as the tallest panel and the page doesn't jump on auto-advance.
 *
 * The active tab's pill glides between tabs (Motion `layoutId`) and carries the progress bar, a CSS
 * animation: when it ends, the next tab activates, so there are no timers. Advancing pauses while the
 * tabs are off-screen, the browser tab is hidden, or the visitor paused it. Panel changes are a GSAP
 * cross-fade. Under reduced motion the kit disables CSS animations, so nothing auto-advances, and the
 * GSAP and Motion transitions are skipped.
 */
export function AutoplayTabs({
  idPrefix,
  label,
  tabs,
  panels,
  intervalMs = 7000,
  pauseable = false,
  className,
}: AutoplayTabsProps) {
  const [active, setActive] = useState(0);
  const [inView, setInView] = useState(false);
  const [pageHidden, setPageHidden] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [fade, setFade] = useState({ start: false, end: false });
  const rootRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const panelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const previous = useRef(0);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting);
        if (entry.isIntersecting) void loadGsapCore();
      },
      { threshold: 0.25 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onVisibility = () => setPageHidden(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // Edge fades on the tab bar, only on a side that has more tabs to scroll to.
  const measureRail = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    const max = rail.scrollWidth - rail.clientWidth;
    // RTL scrollLeft runs 0 → -max in current browsers; the distance from the start is what matters.
    const fromStart = Math.abs(rail.scrollLeft);
    const next = { start: fromStart > 4, end: fromStart < max - 4 };
    setFade((current) => (current.start === next.start && current.end === next.end ? current : next));
  }, []);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    measureRail();
    const observer = new ResizeObserver(measureRail);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [measureRail]);

  // Keep the active tab in view inside the bar. scrollBy on the bar only: scrollIntoView would also
  // scroll the page, which an auto-advance must never do.
  useEffect(() => {
    const rail = railRef.current;
    const tab = tabRefs.current[active];
    if (!rail || !tab || rail.scrollWidth <= rail.clientWidth) return;
    const railBox = rail.getBoundingClientRect();
    const tabBox = tab.getBoundingClientRect();
    if (tabBox.left >= railBox.left + 24 && tabBox.right <= railBox.right - 24) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    rail.scrollBy({
      left: tabBox.left + tabBox.width / 2 - (railBox.left + railBox.width / 2),
      behavior: reduce ? "auto" : "smooth",
    });
  }, [active]);

  // GSAP cross-fade: the outgoing panel lifts away while the incoming panel's items stagger in.
  // Skipped on first paint (SSR content is already there) and under reduced motion.
  useEffect(() => {
    const from = previous.current;
    previous.current = active;
    if (from === active) return;
    const outgoing = panelRefs.current[from];
    const incoming = panelRefs.current[active];
    if (!incoming || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let timeline: { progress: (value: number) => unknown; kill: () => void } | undefined;
    let cancelled = false;
    void loadGsapCore().then((gsap) => {
      if (cancelled) return;
      const items = incoming.querySelectorAll<HTMLElement>("[data-tab-animate]");
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      if (outgoing) {
        // The outgoing panel is already hidden by its data-state; hold it visible for the fade.
        tl.fromTo(
          outgoing,
          { autoAlpha: 1, y: 0, filter: "blur(0px)" },
          { autoAlpha: 0, y: -14, filter: "blur(4px)", duration: 0.28, ease: "power2.in", clearProps: "all" },
          0,
        );
      }
      tl.fromTo(
        items.length > 0 ? items : incoming,
        { autoAlpha: 0, y: 24, filter: "blur(6px)" },
        {
          autoAlpha: 1,
          y: 0,
          filter: "blur(0px)",
          duration: 0.6,
          stagger: 0.06,
          clearProps: "opacity,visibility,transform,filter",
        },
        outgoing ? 0.14 : 0,
      );
      timeline = tl;
    });
    return () => {
      cancelled = true;
      // Jump a cut-short switch to its end so clearProps runs and no panel is left half-faded.
      timeline?.progress(1);
      timeline?.kill();
    };
  }, [active]);

  const visible = inView && !pageHidden;
  const running = visible && !userPaused;
  const PauseIcon = userPaused ? Play : Pause;

  const select = (index: number, focus = false) => {
    const next = (index + tabs.length) % tabs.length;
    setActive(next);
    if (focus) tabRefs.current[next]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const keyMap: Record<string, number> = {
      ArrowLeft: rtl ? active + 1 : active - 1,
      ArrowRight: rtl ? active - 1 : active + 1,
      Home: 0,
      End: tabs.length - 1,
    };
    if (event.key in keyMap) {
      event.preventDefault();
      select(keyMap[event.key], true);
    }
  };

  const progressStyle = { "--tab-duration": `${intervalMs}ms` } as CSSProperties;

  return (
    <div ref={rootRef} className={cn("flex flex-col gap-8 md:gap-10", className)}>
      <div className="flex items-center gap-3">
        <div
          ref={railRef}
          role="tablist"
          aria-label={label}
          aria-orientation="horizontal"
          onKeyDown={onKeyDown}
          onScroll={measureRail}
          data-fade-start={fade.start ? "" : undefined}
          data-fade-end={fade.end ? "" : undefined}
          className="tab-rail flex min-w-0 flex-1 snap-x snap-proximity gap-1 overflow-x-auto rounded-ctl border border-line bg-surface p-1"
        >
          {tabs.map((tab, index) => {
            const selected = index === active;
            return (
              <button
                key={tab.id}
                ref={(node) => {
                  tabRefs.current[index] = node;
                }}
                type="button"
                role="tab"
                id={`${idPrefix}-tab-${tab.id}`}
                aria-controls={`${idPrefix}-panel-${tab.id}`}
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => select(index)}
                className={cn(
                  "relative isolate flex min-h-11 shrink-0 cursor-pointer snap-start items-center rounded-[calc(var(--radius-ctl)-4px)] bg-transparent px-4 text-base font-medium whitespace-nowrap transition-colors duration-300 md:px-5",
                  selected ? "text-surface" : "text-fg-muted hover:bg-fg/5 hover:text-fg",
                )}
              >
                {selected ? (
                  <motion.span
                    layoutId={`${idPrefix}-pill`}
                    aria-hidden="true"
                    className="absolute inset-0 -z-10 overflow-hidden rounded-[inherit] bg-fg"
                    transition={{ type: "spring", bounce: 0.18, duration: 0.5 }}
                  >
                    <span className="tab-progress tab-progress--pill absolute inset-x-3 bottom-1">
                      <span
                        // Re-keyed on every change so the bar restarts from zero, even on a manual pick.
                        key={active}
                        className="tab-progress__bar block"
                        style={progressStyle}
                        data-running=""
                        data-paused={running ? undefined : ""}
                        onAnimationEnd={() => setActive((current) => (current + 1) % tabs.length)}
                      />
                    </span>
                  </motion.span>
                ) : null}
                {tab.label}
              </button>
            );
          })}
        </div>
        {pauseable && tabs.length > 1 ? (
          <button
            type="button"
            onClick={() => setUserPaused((current) => !current)}
            aria-label={userPaused ? "تشغيل التبديل التلقائي" : "إيقاف التبديل التلقائي"}
            title={userPaused ? "تشغيل التبديل التلقائي" : "إيقاف التبديل التلقائي"}
            aria-pressed={userPaused}
            className="ma-btn ma-btn--ghost ma-btn--icon size-11 min-h-11 shrink-0"
          >
            <PauseIcon aria-hidden="true" className="size-4" />
          </button>
        ) : null}
      </div>

      <div className="grid">
        {tabs.map((tab, index) => {
          const selected = index === active;
          return (
            <div
              key={tab.id}
              ref={(node) => {
                panelRefs.current[index] = node;
              }}
              role="tabpanel"
              id={`${idPrefix}-panel-${tab.id}`}
              aria-labelledby={`${idPrefix}-tab-${tab.id}`}
              aria-hidden={selected ? undefined : true}
              data-state={selected ? "active" : "inactive"}
              tabIndex={selected ? 0 : -1}
              className="tab-stage__panel min-w-0 [grid-area:1/1]"
              inert={!selected}
            >
              <TabPanelContext.Provider value={{ active: selected, visible, paused: userPaused }}>
                {panels[index]}
              </TabPanelContext.Provider>
            </div>
          );
        })}
      </div>
    </div>
  );
}
