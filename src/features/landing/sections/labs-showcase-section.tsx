import { ArrowLeft, Check, Clock, FlaskConical } from "lucide-react";

import { Marquee } from "@/components/motion/marquee";
import { AppLink } from "@/components/ui/app-link";
import { solidBg } from "@/components/ui/brand-colors";
import { ButtonLink } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/section-header";
import { routes } from "@/config/routes";
import { journey } from "@/features/labs/content/nuqta/company";
import { FREE_LAB_SLUG } from "@/features/labs/model/access";
import { findLab, labs } from "@/features/labs/model/catalog";
import type { LabDefinition } from "@/features/labs/model/types";
import { ScrollArrows } from "@/components/ui/scroll-arrows";
import { cn } from "@/lib/cn";

import { JourneyTimeline } from "../components/journey-timeline";
import { LabsDemoConsole } from "../components/labs-demo-console";
import { comparisonRows, demoLab } from "../content/labs-showcase";

const EDGE_FADE =
  "[mask-image:linear-gradient(to_right,transparent,#000_8%,#000_92%,transparent)] max-sm:[mask-image:linear-gradient(to_right,transparent,#000_4%,#000_96%,transparent)]";

function LabCard({ lab }: { lab: LabDefinition }) {
  return (
    <AppLink
      href={routes.lab(lab.slug)}
      className="group flex h-full w-72 flex-col gap-3 rounded-panel border border-line bg-surface p-5 transition-colors hover:border-line-strong sm:w-80"
    >
      <span className="flex items-center justify-between gap-2">
        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold text-ink", solidBg(lab.color))}>{lab.categoryName}</span>
        <span className="inline-flex items-center gap-1 text-xs text-fg-muted tabular-nums">
          <Clock aria-hidden="true" className="size-3.5" />
          {lab.minutes} د · {lab.difficulty}
        </span>
      </span>
      <span className="text-base font-bold leading-snug">{lab.title}</span>
      <span className="text-sm leading-6 text-fg-muted">{lab.tagline}</span>
      <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
        ادخل المختبر
        <ArrowLeft aria-hidden="true" className="ma-icon-dir size-4 transition-transform group-hover:-translate-x-1 motion-reduce:transition-none" />
      </span>
    </AppLink>
  );
}

/**
 * Landing «المختبرات العملية»: proves Mastery is learning by doing, not watching. Kept short: the
 * title, the playable slice of the support lab (with the way in under it) beside lab-vs-video, the
 * six-lab «نقطة» journey as one strip, and a rail of every other lab. Server-rendered apart from the
 * console and the timeline's entrance.
 */
export function LabsShowcaseSection() {
  const journeySlugs = new Set<string>(journey.map((step) => step.slug));
  const journeyLabs = journey.map((step) => ({ step, lab: findLab(step.slug) })).filter((item) => item.lab);
  const railLabs = labs.filter((lab) => !journeySlugs.has(lab.slug) && lab.slug !== demoLab.slug);

  return (
    <section id="labs" aria-labelledby="labs-title" data-landing-surface="base" className="ma-section cv-auto overflow-hidden">
      <div className="ma-container">
        <SectionHeader
          id="labs-title"
          title="لا تكتفِ بالمشاهدة. ادخل الموقف واتخذ القرار."
          lead="مواقف عمل حقيقية تتخذ فيها القرار، ومراقب يقيّم أداءك فورًا. جرّب الآن، هنا في الصفحة."
        />

        {/* 1. The playable teaser and the way in, beside why a lab beats a video course. */}
        <div className="mt-8 grid items-stretch gap-6 short:mt-6 md:mt-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)] lg:gap-8">
          <div className="flex min-w-0 flex-col gap-4">
            <LabsDemoConsole />
            <div className="flex flex-wrap gap-3">
              <ButtonLink href={routes.lab(FREE_LAB_SLUG)} variant="primary" className="flex-1">
                جرّب معمل مجاني
              </ButtonLink>
              <ButtonLink href={routes.labs} variant="soft" className="flex-1">
                كل المختبرات
              </ButtonLink>
            </div>
          </div>

          <div className="flex min-w-0 flex-col rounded-panel border border-line p-5 md:p-6">
            <h3 className="m-0 flex items-center gap-2 text-lg font-bold md:text-xl">
              <FlaskConical aria-hidden="true" className="size-5 shrink-0 text-accent" />
              تجربة عمل كاملة، لا مشاهدة فقط
            </h3>
            <ul className="m-0 mt-5 flex flex-1 list-none flex-col justify-between gap-3 p-0">
              {comparisonRows.map((row) => (
                <li key={row.lab} className="flex items-start gap-3">
                  <Check aria-hidden="true" className="mt-1.5 size-4 shrink-0 text-accent" strokeWidth={3} />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm leading-6 font-bold md:text-base">{row.lab}</span>
                    {/* What a video course gives instead: left out on phones, where the list alone says it. */}
                    <span className="text-xs text-fg-muted line-through decoration-fg-muted/50 max-md:hidden">
                      <span className="sr-only">بدل الدورة التقليدية: </span>
                      {row.video}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* 2. The six-lab «نقطة» company journey, as one strip at every width. */}
        <div className="mt-10 flex min-w-0 flex-col gap-5 md:mt-12">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
            <div className="flex min-w-0 flex-col gap-1">
              <h3 className="m-0 text-lg font-bold md:text-xl">شركة واحدة، ست مختبرات، رحلة كاملة</h3>
              <p className="m-0 text-sm leading-6 text-fg-muted">تابع «نقطة»، شركة تقنية ناشئة في الرياض، من السجل التجاري إلى التدقيق قبل الاستحواذ.</p>
            </div>
            <AppLink href={routes.lab(journey[0].slug)} className="ma-link inline-flex min-h-11 items-center gap-2 text-sm font-semibold">
              ابدأ من الخطوة الأولى
              <ArrowLeft aria-hidden="true" className="ma-icon-dir size-4" />
            </AppLink>
          </div>
          <ScrollArrows className="max-lg:-mx-4 sm:max-lg:-mx-6">
            <JourneyTimeline horizontal className="m-0 flex list-none gap-3 overflow-x-auto px-4 pb-2 sm:px-6 lg:grid lg:grid-cols-6 lg:overflow-visible lg:px-0 lg:pb-0">
              {journeyLabs.map(({ step, lab }, index) =>
                lab ? (
                  <li key={step.slug} data-tl-step className="relative w-40 shrink-0 lg:w-auto">
                    {index < journeyLabs.length - 1 ? (
                      <span aria-hidden="true" data-tl-line className="absolute start-11 -end-3 top-[1.125rem] h-0.5 bg-line-strong/25" />
                    ) : null}
                    <AppLink href={routes.lab(lab.slug)} className="group flex flex-col gap-3">
                      <span
                        data-tl-dot
                        className={cn("relative grid size-9 shrink-0 place-content-center rounded-full text-sm font-bold text-ink ring-4 ring-surface group-hover:outline-2 group-hover:outline-offset-2 group-hover:outline-line-strong", solidBg(lab.color))}
                      >
                        {step.step}
                      </span>
                      <span data-tl-text className="flex min-w-0 flex-col gap-0.5 pe-3">
                        <span className="text-sm font-bold group-hover:underline">{step.short}</span>
                        <span className="inline-flex items-center gap-1 text-xs text-fg-muted tabular-nums">
                          <Clock aria-hidden="true" className="size-3.5" />
                          {lab.minutes} دقيقة
                        </span>
                      </span>
                    </AppLink>
                  </li>
                ) : null,
              )}
            </JourneyTimeline>
          </ScrollArrows>
        </div>

        {railLabs.length ? (
          <div className="mt-10 flex items-end justify-between gap-4 md:mt-12">
            <h3 className="m-0 text-lg font-bold md:text-xl">مختبرات أخرى في مجالات مختلفة</h3>
            <AppLink href={routes.labs} className="ma-link inline-flex min-h-11 items-center gap-2 text-sm font-semibold">
              كل المختبرات
              <ArrowLeft aria-hidden="true" className="ma-icon-dir size-4" />
            </AppLink>
          </div>
        ) : null}
      </div>

      {/* 3. Every other lab, scrolling. */}
      {railLabs.length ? (
        <Marquee
          items={railLabs}
          getKey={(lab) => lab.slug}
          label="مختبرات أخرى"
          duration={90}
          repeat={2}
          className={cn("marquee--tight marquee--stretch mt-6", EDGE_FADE)}
          renderItem={(lab) => <LabCard lab={lab} />}
        />
      ) : null}
    </section>
  );
}
