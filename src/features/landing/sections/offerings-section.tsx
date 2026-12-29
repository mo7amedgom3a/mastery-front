import { Check } from "lucide-react";

import { AutoplayTabs } from "@/components/motion/autoplay-tabs";
import { ButtonLink } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";

import { offerings, type Offering } from "../content/offerings";
import { OfferingVisual } from "./offering-visuals";

function OfferingPanel({ offering }: { offering: Offering }) {
  return (
    <div className="grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-12">
      <div className="flex flex-col items-start gap-5">
        <h3 data-tab-animate className="m-0 text-2xl leading-snug font-bold md:text-4xl md:leading-tight">
          {offering.title}
        </h3>
        <p data-tab-animate className="t-lead m-0">
          {offering.body}
        </p>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {offering.points.map((point) => (
            <li key={point} data-tab-animate className="flex items-start gap-2.5 leading-7">
              <Check aria-hidden="true" className="mt-1.5 size-4 shrink-0 text-accent" strokeWidth={3} />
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
    All panels are in the HTML for crawlers. The page's main section, right after the hero (BUG-011),
    on a hairline frame in the section's own tone: the title says what it is, the tabs list the rest. */
export function OfferingsSection() {
  return (
    <Section id="offerings" aria-labelledby="offerings-title" data-landing-surface="base">
      <SectionHeader id="offerings-title" title="كل طرق التعلّم في منصة واحدة" />
      <div className="mt-6 rounded-panel border border-line bg-fg/[0.03] p-4 md:mt-8 md:p-8">
        <AutoplayTabs
          idPrefix="offerings"
          label="خدمات أكاديمية ماستري"
          pauseable
          tabs={offerings.map(({ id, label }) => ({ id, label }))}
          panels={offerings.map((offering) => (
            <OfferingPanel key={offering.id} offering={offering} />
          ))}
        />
      </div>
    </Section>
  );
}
