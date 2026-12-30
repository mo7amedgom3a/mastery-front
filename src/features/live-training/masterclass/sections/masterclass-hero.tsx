import { CalendarDays, Clock, FileText, MonitorPlay, Play } from "lucide-react";
import Image from "next/image";
import type { CSSProperties } from "react";

import { AskAdvisorBlock } from "@/features/advisor/components/ask-advisor-block";
import { buttonClass } from "@/components/ui/button";
import { AutoPrice } from "@/features/promotions/components/auto-price";
import { formatNumber } from "@/lib/format";

import { OutlineWord } from "../../components/outline-word";
import { TrailerButton } from "../../components/trailer-button";
import { detailCopy, spotlightCopy } from "../../content/copy";
import type { LiveTrainingDetailVM } from "../../model/types";
import type { MasterclassContent } from "../content/types";
import { Countdown } from "./countdown";

const dateFormatter = (timeZone: string) =>
  new Intl.DateTimeFormat("ar-u-nu-latn", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone });
const hijriFormatter = (timeZone: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "long", year: "numeric", timeZone });

/** "الأحد، 4 أبريل 2027" and "27 شوال 1448 هـ" for the first session; null when the start is unknown. */
export function startDates(training: Pick<LiveTrainingDetailVM, "startsAt" | "timezone">) {
  const start = new Date(training.startsAt);
  if (!training.startsAt || Number.isNaN(start.getTime())) return null;
  const zone = training.timezone || "Asia/Riyadh";
  return { gregorian: dateFormatter(zone).format(start), hijri: hijriFormatter(zone).format(start) };
}

/** The ★ inside «النجـ★ـم». */
function Star() {
  return (
    <svg viewBox="0 0 24 24" className="mc-wordmark__star" aria-hidden="true">
      <path fill="currentColor" d="M12 1.5l3.09 6.88 7.41.76-5.56 5 1.6 7.36L12 17.77 5.46 21.5l1.6-7.36-5.56-5 7.41-.76z" />
    </svg>
  );
}

/**
 * Cinematic opening: the trainers' cutout under a soft coral light, the outlined English
 * name down the side, the «المدرب النجـ★ـم» wordmark, the start date (Gregorian + Hijri) with a live
 * countdown, the price and the booking actions. Intro motion is CSS (`.mc-intro`, `masterclass.css`);
 * the scroll parallax is `MasterclassMotion` (`data-mc-*` hooks).
 */
export function MasterclassHero({ training, content, filmLink = false }: { training: LiveTrainingDetailVM; content: MasterclassContent | null; /** The film sits right under the hero: link to it instead of opening the trailer dialog. */ filmLink?: boolean }) {
  const dates = startDates(training);
  const [first, second] = content?.hero.wordmark ?? [training.title, ""];
  const secondHead = second.slice(0, -1);
  const secondTail = second.slice(-1);

  return (
    <section data-mc-hero aria-labelledby="mc-title" className="mc-hero flex flex-col">
      <span aria-hidden="true" className="mc-hero__spot" />

      {/* The word belongs to the opening: its strip ends where the trainers' band starts. */}
      <div className="relative flex flex-1 flex-col">
        <OutlineWord text={training.titleEn} variant="hero" />
        <div className="ma-container relative grid flex-1 items-end gap-8 pt-10 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:pt-14">
          <div data-mc-copy className="relative z-10 flex flex-col items-start pb-10 md:pb-16">
            <div className="mc-intro flex flex-wrap items-center gap-2" style={{ "--d": 0 } as CSSProperties}>
              <span className="ma-tag gap-2 bg-white/10 text-white">
                <span aria-hidden="true" className="mc-live-dot" />
                بث مباشر · <span className="mc-latin text-[0.7rem]">Online</span>
              </span>
              {training.cohort ? <span className="ma-tag ma-tag--soft">{training.cohort}</span> : null}
            </div>

            {content ? (
              <p className="mc-intro m-0 mt-6 max-w-[34rem] text-base font-medium text-fg-muted" style={{ "--d": 1 } as CSSProperties}>
                {content.hero.kicker}
              </p>
            ) : null}

            <h1 id="mc-title" className="mc-wordmark mt-3">
              <span className="sr-only">{training.title}</span>
              <span aria-hidden="true">
                <span className="mc-wordmark__line">{first}</span>
                {second ? (
                  <span className="mc-wordmark__line">
                    {secondHead}ـ
                    <Star />ـ{secondTail}
                  </span>
                ) : null}
              </span>
            </h1>

            {training.titleEn ? (
              <p dir="ltr" lang="en" className="mc-intro mc-latin m-0 mt-1 text-sm font-bold text-[var(--coral)]" style={{ "--d": 3 } as CSSProperties}>
                {training.titleEn}
              </p>
            ) : null}
            <p className="mc-intro t-lead m-0 mt-5 max-w-[36rem] text-white/85" style={{ "--d": 4 } as CSSProperties}>
              {content?.hero.promise ?? training.subtitle}
            </p>

            {dates ? (
              <div className="mc-intro mt-7 flex w-full flex-col gap-4" style={{ "--d": 5 } as CSSProperties}>
                <ul className="m-0 grid list-none gap-x-6 gap-y-2 p-0 text-[15px] sm:grid-cols-2">
                  <li className="flex items-start gap-2">
                    <CalendarDays aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
                    <span>
                      <strong className="font-bold">{dates.gregorian}</strong>
                      <span className="block text-sm text-fg-muted">الموافق {dates.hijri}</span>
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
                    <span>
                      {training.sessionTime}
                      {content ? <span className="block text-sm text-fg-muted">{content.hero.sessionsNote}</span> : null}
                    </span>
                  </li>
                  <li className="flex items-start gap-2 sm:col-span-2">
                    <MonitorPlay aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
                    {training.location}
                  </li>
                </ul>
                <Countdown target={training.startsAt} />
              </div>
            ) : null}

            <div className="mc-intro mt-8 flex flex-wrap items-center gap-x-5 gap-y-4" style={{ "--d": 6 } as CSSProperties}>
              {training.price.current ? (
                <p className="m-0 flex flex-col tabular-nums">
                  <AutoPrice price={training.price} className="mc-offer__price text-4xl font-bold" struckClassName="text-lg text-fg-muted">
                    {training.priceSar ? (
                      <span className="text-sm text-fg-muted">
                        أو {formatNumber(training.priceSar)} {spotlightCopy.sar}
                      </span>
                    ) : null}
                  </AutoPrice>
                </p>
              ) : null}
              <a href="#booking" data-mc-cta className={buttonClass({ variant: "primary", size: "lg" })}>
                {training.scheduled ? "احجز مقعدك الآن" : detailCopy.registerNext}
              </a>
              {filmLink ? (
                <a href="#film" className={buttonClass({ variant: "ghost", size: "lg" })}>
                  <Play aria-hidden="true" className="size-4 fill-current" />
                  {spotlightCopy.trailer}
                </a>
              ) : training.trailerEmbedUrl ? (
                <TrailerButton
                  embedUrl={training.trailerEmbedUrl}
                  title={training.title}
                  label={spotlightCopy.trailer}
                  dialogLabel={spotlightCopy.trailerDialog}
                  className={buttonClass({ variant: "ghost", size: "lg" })}
                />
              ) : null}
              {training.brochureUrl ? (
                <a href={training.brochureUrl} target="_blank" rel="noopener noreferrer" className="ma-link inline-flex items-center gap-2 text-[15px]">
                  <FileText aria-hidden="true" className="size-4" />
                  {detailCopy.brochure}
                </a>
              ) : null}
            </div>
          </div>

          {training.heroImage ? (
            <div data-mc-cutout className="mc-hero__people relative -mx-4 self-end md:mx-0 md:self-center">
              <Image
                src={training.heroImage}
                alt={training.trainerName}
                width={1100}
                height={1100}
                priority
                sizes="(min-width: 1280px) 720px, (min-width: 768px) 50vw, 100vw"
                className="mc-hero__cutout mx-auto block h-auto max-h-[78svh] w-full object-contain object-bottom"
              />
            </div>
          ) : null}
        </div>
      </div>

      {content ? (
        <div className="relative z-10 border-t border-[var(--line)] bg-black/40 backdrop-blur">
          <div className="ma-container grid gap-6 py-6 lg:grid-cols-3 lg:gap-8">
            {content.hero.trainers.map((trainer) => (
              <div key={trainer.name} className={`mc-tone-${trainer.tone} flex items-center gap-4`}>
                {/* The name is right beside it. */}
                <Image src={trainer.photo} alt="" width={72} height={72} className="mc-avatar size-[72px]" />
                <div className="flex min-w-0 flex-col gap-1">
                  <strong className="text-lg font-bold">{trainer.name}</strong>
                  <span className="text-sm leading-6 text-fg-muted">{trainer.role}</span>
                </div>
              </div>
            ))}
            <div className="flex flex-col gap-1 text-sm leading-6">
              <strong className="font-bold">{content.hero.accreditation.lead}</strong>
              {content.hero.accreditation.items.map((item) => (
                <span key={item} className="text-fg-muted">
                  · {item}
                </span>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* Under the opening, not in the copy column: there it made the copy far taller than the cutout and pushed the trainers off the first screen. */}
      <div className="relative z-10">
        <div className="ma-container pt-8 pb-10">
          <AskAdvisorBlock type="live_diploma" slug={training.catalogSlug} title={training.title} className="max-w-none lg:flex-row lg:items-center lg:justify-between lg:gap-8 lg:px-6" />
        </div>
      </div>
    </section>
  );
}
