import { Check } from "lucide-react";

import { AutoplayTabs } from "@/components/motion/autoplay-tabs";
import { ButtonLink } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";

import { offerings, type Offering } from "../content/offerings";
import { OfferingVisual } from "./offering-visuals";

function OfferingPanel({ offering, position }: { offering: Offering; position: number }) {
  return (
    <div className="grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-12">
      <div className="flex flex-col items-start gap-5">
        <span data-tab-animate className="text-sm text-fg-muted tabular-nums" dir="ltr">
          {String(position).padStart(2, "0")} / {String(offerings.length).padStart(2, "0")}
        </span>
        <h3 data-tab-animate className="m-0 text-2xl leading-snug font-bold md:text-4xl md:leading-tight">
          {offering.title}
        </h3>
        <p data-tab-animate className="t-lead m-0">
          {offering.body}
        </p>
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {offering.points.map((point) => (
            <li
              key={point}
              data-tab-animate
              className="inline-flex items-center gap-2 rounded-chip border border-line bg-surface py-1.5 ps-1.5 pe-3 text-sm"
            >
              <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded-[4px] bg-accent text-on-accent">
                <Check className="size-3.5" strokeWidth={3} />
              </span>
              {point}
            </li>
          ))}
        </ul>
        <div data-tab-animate className="mt-1">
          <ButtonLink href={offering.cta.href} variant="secondary">
            {offering.cta.label}
          </ButtonLink>
        </div>
      </div>
      <OfferingVisual id={offering.id} color={offering.color} />
    </div>
  );
}

/** Every way to learn at Mastery, as timed tabs over one stage: a single-row tab bar, so a new
    offering adds a tab rather than height, and an animated scene per offering (offering-visuals).
    All panels are in the HTML for crawlers. The page's main section, right after the hero, set on a
    framed panel so it stands out (BUG-011). */
export function OfferingsSection() {
  return (
    <Section id="offerings" aria-labelledby="offerings-title" data-landing-surface="base">
      <SectionHeader
        id="offerings-title"
        label="ماذا نقدّم"
        title="كل طرق التعلّم في منصة واحدة"
        lead="دورات مسجّلة، ودبلومات مسجّلة أو بثاً مباشراً، ومختبرات محاكاة تفاعلية، ومساعد «ماستري الذكي» للمذاكرة، وباقات وحزم واستشارات فردية، وبودكاست مجاني — وبرامج تدريب مخصّصة للشركات."
      />
      <div className="mt-10 rounded-panel border border-line bg-surface-alt p-5 md:mt-12 md:p-10 short:mt-8">
        <AutoplayTabs
          idPrefix="offerings"
          label="خدمات أكاديمية ماستري"
          pauseable
          tabs={offerings.map(({ id, label }) => ({ id, label }))}
          panels={offerings.map((offering, index) => (
            <OfferingPanel key={offering.id} offering={offering} position={index + 1} />
          ))}
        />
      </div>
    </Section>
  );
}
