"use client";

import { CalendarDays, Check, Clock, Sparkles, Wrench } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent } from "react";

import { OutlineWord } from "../../components/outline-word";
import { sectionWord } from "../../content/section-words";
import type { AgendaWeek, MasterclassContent } from "../content/types";
import { ScrollArrows } from "@/components/ui/scroll-arrows";
import { useStackScroll } from "../motion/use-stack-scroll";

function WeekPanel({ week, id }: { week: AgendaWeek; id: string }) {
  // The cards stick under the header and the sticky week bar (~5.5rem).
  const stackRef = useStackScroll<HTMLOListElement>([], { offset: 96 });

  return (
    <div id={id} data-mc-week className={`mc-week mc-tone-${week.tone}`}>
      <header className="mc-panel grid gap-6 overflow-hidden p-6 md:grid-cols-[minmax(0,1fr)_auto] md:p-8">
        <div className="flex flex-col gap-2">
          <span className="mc-eyebrow">{week.label} · مع {week.trainer}</span>
          <h3 className="m-0 text-2xl font-bold md:text-3xl">{week.title}</h3>
          <p className="m-0 max-w-[44rem] text-[15px] leading-7 text-fg-muted">{week.lead}</p>
        </div>
        <ul className="m-0 flex list-none flex-col gap-2 self-end p-0 text-sm">
          <li className="flex items-center gap-2">
            <CalendarDays aria-hidden="true" className="size-4 text-[var(--tone)]" />
            {week.dates}
          </li>
          <li className="flex items-center gap-2">
            <Clock aria-hidden="true" className="size-4 text-[var(--tone)]" />
            {week.time} بتوقيت مكة
          </li>
        </ul>
      </header>

      <ol ref={stackRef} className="mc-stack m-0 mt-6 flex list-none flex-col gap-4 p-0">
        {week.days.map((day, index) => (
          <li key={day.title}>
            <article className="mc-day mc-panel grid gap-5 p-6 md:grid-cols-[7rem_minmax(0,1fr)] md:p-8">
              <div className="flex items-baseline gap-3 md:flex-col md:gap-1">
                <span className="text-sm text-fg-muted">اليوم</span>
                <span dir="ltr" aria-hidden="true" className="mc-day__num">
                  {String(index + 1).padStart(2, "0")}
                </span>
              </div>
              <div className="flex flex-col gap-3">
                <h4 className="m-0 text-xl font-bold">
                  <span className="sr-only">اليوم {index + 1}: </span>
                  {day.title}
                  {day.titleEn ? (
                    <span dir="ltr" lang="en" className="mc-latin ms-2 inline-block text-[0.7rem] font-bold text-[var(--tone)]">
                      {day.titleEn}
                    </span>
                  ) : null}
                </h4>
                <ul className="m-0 grid list-none gap-2.5 p-0">
                  {day.points.map((point) => (
                    <li key={point} className="flex items-start gap-3 text-[15px] leading-7 text-white/85">
                      <Check aria-hidden="true" className="mt-1.5 size-4 shrink-0 text-[var(--tone)]" />
                      {point}
                    </li>
                  ))}
                </ul>
                {day.bonus ? (
                  <p className="m-0 flex items-start gap-2 rounded-ctl bg-[var(--tone-soft)] px-3 py-2 text-sm text-white">
                    <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--tone)]" />
                    {day.bonus}
                  </p>
                ) : null}
              </div>
            </article>
          </li>
        ))}
      </ol>

      {week.review ? (
        <div className="mt-6">
          <p className="m-0 font-bold">{week.review.title}</p>
          <ul className="m-0 mt-3 flex list-none flex-wrap gap-2 p-0">
            {week.review.items.map((item) => (
              <li key={item} className="rounded-full border border-[color-mix(in_srgb,var(--tone)_45%,transparent)] px-3 py-1.5 text-sm">
                {item}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {week.interlude ? (
        <aside aria-label={week.interlude.label} className="mc-panel mt-8 overflow-hidden border-dashed p-6 md:p-8" style={{ borderColor: "color-mix(in srgb, var(--tone) 50%, transparent)" }}>
          <div className="flex flex-wrap items-center gap-3">
            <span className="grid size-10 place-items-center rounded-full bg-[var(--tone-soft)]">
              <Wrench aria-hidden="true" className="size-5 text-[var(--tone)]" />
            </span>
            <span className="font-bold">{week.interlude.label}</span>
            <span dir="ltr" className="mc-latin text-xs text-[var(--tone)]">
              {week.interlude.labelEn}
            </span>
            <span className="ms-auto text-sm text-fg-muted tabular-nums">{week.interlude.dates}</span>
          </div>
          <h4 className="m-0 mt-4 text-xl font-bold md:text-2xl">{week.interlude.title}</h4>
          <p className="m-0 mt-2 max-w-[48rem] text-[15px] leading-7 text-fg-muted">{week.interlude.lead}</p>
          <ul className="m-0 mt-5 grid list-none gap-3 p-0 sm:grid-cols-2">
            {week.interlude.points.map((point) => (
              <li key={point} className="flex items-start gap-3 text-[15px] leading-7">
                <Check aria-hidden="true" className="mt-1.5 size-4 shrink-0 text-[var(--tone)]" />
                {point}
              </li>
            ))}
          </ul>
          {week.interlude.note ? <p className="m-0 mt-5 border-s-2 border-[var(--tone)] ps-4 text-sm leading-7 text-fg-muted">{week.interlude.note}</p> : null}
        </aside>
      ) : null}
    </div>
  );
}

/**
 * «تفاصيل مخيم المدرب النجم»: the three weeks one after another (each in its trainer's colour), each
 * week's days as stacked cards that pile up as you scroll (ported `useStackScroll`), then the applied
 * bootcamp after it. A sticky week bar follows the reading: finishing a week's scroll hands over to the
 * next week, its tile lights up and fills with how far through that week you are. A tile jumps to its
 * week. Every day is in the page's HTML. On phones the bar scrolls sideways and keeps the current tile in view.
 */
export function DayAgenda({ agenda }: { agenda: MasterclassContent["agenda"] }) {
  const [active, setActive] = useState(0);
  const barRef = useRef<HTMLElement>(null);
  const weeksRef = useRef<HTMLDivElement>(null);
  const links = useRef<(HTMLAnchorElement | null)[]>([]);

  useEffect(() => {
    const weeks = weeksRef.current;
    const bar = barRef.current;
    if (!weeks || !bar) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const blocks = Array.from(weeks.querySelectorAll<HTMLElement>("[data-mc-week]"));
      // The reading line: just under the sticky header and week bar.
      const line = bar.getBoundingClientRect().bottom + 24;
      let current = 0;
      blocks.forEach((block, index) => {
        const rect = block.getBoundingClientRect();
        if (rect.top <= line) current = index;
        const progress = Math.min(1, Math.max(0, (line - rect.top) / Math.max(1, rect.height - (window.innerHeight - line) * 0.5)));
        links.current[index]?.style.setProperty("--week-progress", progress.toFixed(3));
      });
      setActive((prev) => (prev === current ? prev : current));
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    frame = window.requestAnimationFrame(update);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  // A tile jumps to its week, landing just under the sticky bar (where the reading line is).
  const jump = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    const target = document.getElementById(id);
    const bar = barRef.current;
    if (!target || !bar) return;
    event.preventDefault();
    const goal = () => target.getBoundingClientRect().top + window.scrollY - (bar.getBoundingClientRect().bottom + 8);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: goal(), behavior: reduce ? "auto" : "smooth" });
    // A ScrollTrigger refresh mid-way (the stacked cards re-measure) can cut a smooth scroll short:
    // when it settles, finish the jump.
    let settle = 0;
    const finish = () => {
      window.clearTimeout(settle);
      settle = window.setTimeout(() => {
        window.removeEventListener("scroll", finish);
        if (Math.abs(target.getBoundingClientRect().top - (bar.getBoundingClientRect().bottom + 8)) > 4) window.scrollTo({ top: goal(), behavior: "auto" });
      }, 160);
    };
    window.addEventListener("scroll", finish, { passive: true });
    finish();
    window.history.replaceState(null, "", `#${id}`);
  };

  return (
    <section id="curriculum" aria-labelledby="agenda-title" className="relative isolate scroll-mt-[var(--header-h)] py-20">
      <OutlineWord text={sectionWord("curriculum")} />
      <div className="ma-container">
        <p className="mc-eyebrow m-0">البرنامج يوماً بيوم</p>
        <h2 id="agenda-title" className="t-section m-0 mt-3">
          {agenda.title}
        </h2>
        <p className="t-lead m-0 mt-2 max-w-[48rem]">{agenda.lead}</p>

        <ScrollArrows className="mc-weekbar sticky top-[var(--header-h)] z-20 -mx-4 mt-8">
        <nav ref={barRef} aria-label="أسابيع المخيم" className="flex gap-2 overflow-x-auto px-4 py-3">
          {agenda.weeks.map((week, index) => (
            <a
              key={week.id}
              ref={(node) => {
                links.current[index] = node;
              }}
              href={`#agenda-${week.id}`}
              onClick={(event) => jump(event, `agenda-${week.id}`)}
              aria-current={active === index ? "step" : undefined}
              className={`mc-tab mc-tone-${week.tone} relative flex shrink-0 flex-col items-start overflow-hidden rounded-ctl border border-[var(--line)] px-4 py-2 text-start no-underline transition-colors`}
            >
              <span className="text-sm font-bold">{week.label}</span>
              <span className="text-xs opacity-80">{week.trainer}</span>
              <span aria-hidden="true" className="mc-tab__progress" />
            </a>
          ))}
        </nav>
        </ScrollArrows>

        <div ref={weeksRef} className="mt-6 flex flex-col gap-16">
          {agenda.weeks.map((week) => (
            <WeekPanel key={week.id} week={week} id={`agenda-${week.id}`} />
          ))}
        </div>
      </div>
    </section>
  );
}
