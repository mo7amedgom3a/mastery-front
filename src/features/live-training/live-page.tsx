import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { ButtonLink } from "@/components/ui/button";
import { Section } from "@/components/ui/section";

import { livePageCopy } from "./content/copy";
import type { LiveTrainingVM } from "./model/types";
import { LiveHero } from "./sections/live-hero";
import { LiveStack } from "./sections/live-stack";
import { LiveListJsonLd } from "./seo/list-json-ld";

/**
 * `/live`: every open live training, soonest first, as a cinematic page: a spotlight hero with the
 * broadcast schedule, then one spotlight card per training stacked on scroll (GSAP + Motion).
 */
export function LivePage({ trainings }: { trainings: LiveTrainingVM[] }) {
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} data-theme="dark" className="live-stage text-fg outline-none">
        <LiveHero trainings={trainings} />

        {trainings.length > 0 ? (
          <LiveStack trainings={trainings} />
        ) : (
          <Section aria-label={livePageCopy.title}>
            <div className="flex flex-col items-start gap-4 rounded-panel border border-line p-8">
              <h2 className="m-0 text-xl font-bold">{livePageCopy.empty.title}</h2>
              <p className="m-0 text-fg-muted">{livePageCopy.empty.lead}</p>
              <ButtonLink href={livePageCopy.empty.action.href} variant="primary">
                {livePageCopy.empty.action.label}
              </ButtonLink>
            </div>
          </Section>
        )}
      </main>
      <SiteFooter />
      <LiveListJsonLd trainings={trainings} />
    </>
  );
}
