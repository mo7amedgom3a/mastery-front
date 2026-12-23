import { ArrowLeft, Check, Clock, FlaskConical, LineChart, Lock, Megaphone, PlayCircle, ShieldAlert, X } from "lucide-react";

import { CountUp } from "@/components/motion/count-up";
import { Marquee } from "@/components/motion/marquee";
import { AppLink } from "@/components/ui/app-link";
import { brandBg } from "@/components/ui/brand-colors";
import { ButtonLink } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/section-header";
import { routes } from "@/config/routes";
import { journey } from "@/features/labs/content/nuqta/company";
import { FREE_LAB_SLUG } from "@/features/labs/model/access";
import { findLab, labs } from "@/features/labs/model/catalog";
import { skillLabels, type LabDefinition } from "@/features/labs/model/types";
import { ScrollArrows } from "@/components/ui/scroll-arrows";
import { cn } from "@/lib/cn";

import { JourneyTimeline } from "../components/journey-timeline";
import { LabsDemoConsole } from "../components/labs-demo-console";
import { comparisonRows, demoLab, labMoments, type LabMomentIcon } from "../content/labs-showcase";

const momentIcons: Record<LabMomentIcon, typeof Megaphone> = {
  megaphone: Megaphone,
  chart: LineChart,
  shield: ShieldAlert,
  lock: Lock,
};

const EDGE_FADE =
  "[mask-image:linear-gradient(to_right,transparent,#000_8%,#000_92%,transparent)] max-sm:[mask-image:linear-gradient(to_right,transparent,#000_4%,#000_96%,transparent)]";

function LabCard({ lab }: { lab: LabDefinition }) {
  return (
    <AppLink
      href={routes.lab(lab.slug)}
      className="group flex h-full w-72 flex-col gap-3 rounded-panel border border-line bg-surface p-5 transition-colors hover:border-line-strong sm:w-80"
    >
      <span className="flex items-center justify-between gap-2">
        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold text-ink", brandBg[lab.color])}>{lab.categoryName}</span>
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
 * Landing «المختبرات العملية»: proves Mastery is learning by doing, not watching. Three bands:
 * the header with live catalogue numbers; the playable slice of the support lab beside what the
 * other labs make you do and the way in; then lab-vs-video beside the six-lab «نقطة» journey
 * timeline, and a rail of every other lab. Server-rendered apart from the console, the counters
 * and the timeline's entrance.
 */
export function LabsShowcaseSection() {
  const fields = new Set(labs.map((lab) => lab.categoryName)).size;
  const avgMinutes = Math.round(labs.reduce((sum, lab) => sum + lab.minutes, 0) / Math.max(1, labs.length));
  const stats = [
    { value: labs.length, label: "مختبرًا تفاعليًا جاهزًا الآن" },
    { value: fields, label: "مجالات عمل حقيقية" },
    { value: Object.keys(skillLabels).length, label: "مهارات يقيسها المراقب" },
    { value: avgMinutes, label: "دقيقة في المتوسط لكل مختبر" },
  ];

  const journeySlugs = new Set<string>(journey.map((step) => step.slug));
  const journeyLabs = journey.map((step) => ({ step, lab: findLab(step.slug) })).filter((item) => item.lab);
  const railLabs = labs.filter((lab) => !journeySlugs.has(lab.slug) && lab.slug !== demoLab.slug);

  return (
    <section id="labs" aria-labelledby="labs-title" data-landing-surface="base" className="ma-section cv-auto overflow-hidden">
      <div className="ma-container">
        {/* Header, with the live catalogue numbers beside the title. */}
        <SectionHeader
          id="labs-title"
          label="المختبرات العملية · تعلّم بالممارسة"
          title="لا تكتفِ بالمشاهدة. ادخل الموقف واتخذ القرار."
          lead="سيناريوهات كاملة من بيئات عمل حقيقية: أرقام فعلية، وعملاء وزملاء ومستثمرون يتفاعلون مع كل قرار، ومراقب يقيّم أداءك فورًا. جرّب بنفسك الآن، هنا في الصفحة."
          action={
            <dl className="m-0 grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4 lg:grid-cols-2">
              {stats.map((stat) => (
                <div key={stat.label} className="flex max-w-[11rem] flex-col gap-1">
                  <dt className="order-2 text-xs leading-5 text-fg-muted">{stat.label}</dt>
                  <dd className="order-1 m-0 t-poster text-[clamp(2.25rem,4vw,3.25rem)] leading-none text-accent">
                    <CountUp value={stat.value} />
                  </dd>
                </div>
              ))}
            </dl>
          }
        />

        {/* 1. The playable teaser, beside what the other labs make you do and the way in. */}
        <div className="mt-12 grid items-stretch gap-6 short:mt-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)] lg:gap-8">
          <LabsDemoConsole />

          <aside aria-label="مختبرات أخرى" className="flex flex-col gap-4 rounded-panel border border-line bg-surface-alt p-5 md:p-6">
            <p className="m-0 inline-flex items-center gap-2 text-sm font-bold">
              <PlayCircle aria-hidden="true" className="size-4 text-accent" />
              وفي المختبرات الأخرى ستفعل هذا بنفسك:
            </p>
            <ul className="m-0 flex list-none flex-col p-0">
              {labMoments.map((moment) => {
                const lab = findLab(moment.slug);
                const Icon = momentIcons[moment.icon];
                if (!lab) return null;
                return (
                  <li key={moment.slug} className="border-b border-line last:border-b-0">
                    <AppLink href={routes.lab(lab.slug)} className="group flex items-start gap-3 py-3.5">
                      <span className={cn("grid size-9 shrink-0 place-content-center rounded-ctl text-ink transition-transform group-hover:-rotate-6", brandBg[lab.color])}>
                        <Icon aria-hidden="true" className="size-4.5" />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-sm leading-6 font-bold group-hover:underline">{moment.text}</span>
                        <span className="text-xs text-fg-muted">
                          {lab.title} · {lab.minutes} دقيقة
                        </span>
                      </span>
                      <ArrowLeft aria-hidden="true" className="ma-icon-dir mt-1.5 size-4 shrink-0 text-fg-muted transition-transform group-hover:-translate-x-1 motion-reduce:transition-none" />
                    </AppLink>
                  </li>
                );
              })}
            </ul>
            <div className="mt-auto flex flex-col gap-3 border-t border-line pt-5">
              <div className="flex flex-wrap gap-3">
                <ButtonLink href={routes.lab(FREE_LAB_SLUG)} variant="primary" className="flex-1">
                  جرّب معمل مجاني
                </ButtonLink>
                <ButtonLink href={routes.labs} variant="soft" className="flex-1">
                  كل المختبرات
                </ButtonLink>
              </div>
              <p className="m-0 text-xs leading-5 text-fg-muted">المعمل المجاني بدون تسجيل، وباقي المختبرات ضمن الاشتراك.</p>
            </div>
          </aside>
        </div>

        {/* 2. Why a lab beats a video course, beside the six-lab «نقطة» company journey. */}
        <div className="mt-16 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2 lg:gap-8">
          <div className="relative flex min-w-0 flex-col rounded-panel border-2 border-accent bg-surface p-6 md:p-8">
            <span className="absolute -top-3 start-6 inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-0.5 text-xs font-bold text-ink">
              <FlaskConical aria-hidden="true" className="size-3.5" />
              مختبر ماستري
            </span>
            <h3 className="m-0 text-xl font-bold md:text-2xl">تجربة عمل كاملة، لا مشاهدة فقط</h3>
            <p className="m-0 mt-2 text-sm text-fg-muted">ما تحصل عليه في المختبر، مقابل دورة فيديو تقليدية.</p>
            <ul className="m-0 mt-6 flex flex-1 list-none flex-col justify-between p-0">
              {comparisonRows.map((row) => (
                <li key={row.lab} className="flex items-start gap-3 border-t border-line py-4 first:border-t-0 first:pt-0 last:pb-0">
                  <span aria-hidden="true" className="mt-0.5 grid size-6 shrink-0 place-content-center rounded-full bg-green text-ink">
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="text-sm leading-6 font-bold md:text-base">{row.lab}</span>
                    <span className="inline-flex items-center gap-1.5 text-xs text-fg-muted">
                      <X aria-hidden="true" className="size-3.5 shrink-0 opacity-70" />
                      <span className="sr-only">بدل الدورة التقليدية: </span>
                      <span className="line-through decoration-fg-muted/50">{row.video}</span>
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex min-w-0 flex-col gap-6 overflow-hidden rounded-panel border border-line p-6 md:p-8">
            <div className="flex flex-col gap-2">
              <h3 className="m-0 text-xl font-bold md:text-2xl">شركة واحدة، ست مختبرات، رحلة كاملة</h3>
              <p className="m-0 text-sm leading-6 text-fg-muted">
                تابع «نقطة»، شركة تقنية ناشئة في الرياض، من السجل التجاري إلى غرفة التدقيق قبل الاستحواذ. كل مختبر قصة مستقلة، ومعًا تعيش حياة شركة كاملة.
              </p>
            </div>
            <ScrollArrows className="-mx-6 md:-mx-8 lg:mx-0">
            <JourneyTimeline className="m-0 flex list-none gap-3 overflow-x-auto px-6 pb-2 md:px-8 lg:flex-col lg:gap-0 lg:overflow-visible lg:px-0 lg:pb-0">
              {journeyLabs.map(({ step, lab }, index) =>
                lab ? (
                  <li key={step.slug} data-tl-step className="relative w-40 shrink-0 lg:w-auto">
                    {index < journeyLabs.length - 1 ? (
                      <span
                        aria-hidden="true"
                        data-tl-line
                        className="absolute start-11 -end-3 top-[1.125rem] h-0.5 bg-line-strong/25 lg:start-[1.0625rem] lg:end-auto lg:top-10 lg:bottom-0 lg:h-auto lg:w-0.5"
                      />
                    ) : null}
                    <AppLink href={routes.lab(lab.slug)} className="group flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-4 lg:pb-4">
                      <span
                        data-tl-dot
                        className={cn("relative grid size-9 shrink-0 place-content-center rounded-full text-sm font-bold text-ink ring-4 ring-surface group-hover:outline-2 group-hover:outline-offset-2 group-hover:outline-line-strong", brandBg[lab.color])}
                      >
                        {step.step}
                      </span>
                      <span data-tl-text className="flex min-w-0 flex-col gap-0.5 lg:pt-1.5">
                        <span className="text-sm font-bold group-hover:underline">{step.short}</span>
                        <span className="flex flex-col gap-0.5 text-sm leading-6 text-fg-muted lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-2">
                          <span>{lab.title.replace(/^رحلة نقطة \d+:\s*/, "")}</span>
                          <span className="inline-flex items-center gap-1 text-xs tabular-nums">
                            <Clock aria-hidden="true" className="size-3.5" />
                            {lab.minutes} دقيقة · {lab.phases.length} مراحل
                          </span>
                        </span>
                      </span>
                    </AppLink>
                  </li>
                ) : null,
              )}
            </JourneyTimeline>
            </ScrollArrows>
            <AppLink href={routes.lab(journey[0].slug)} className="ma-link inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold">
              ابدأ من الخطوة الأولى
              <ArrowLeft aria-hidden="true" className="ma-icon-dir size-4" />
            </AppLink>
          </div>
        </div>

        {railLabs.length ? (
          <div className="mt-16 flex items-end justify-between gap-4">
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
