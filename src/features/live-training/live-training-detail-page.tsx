import { FileText } from "lucide-react";

import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { routes } from "@/config/routes";
import { AskAdvisorBlock } from "@/features/advisor/components/ask-advisor-block";
import { FaqSection } from "@/features/landing/sections/faq-section";
import { SectionNav, type SectionNavItem } from "@/features/product-detail/components/section-nav";
import { StickySidebar } from "@/features/product-detail/components/sticky-sidebar";

import { OutlineWord } from "./components/outline-word";
import { detailCopy, livePageCopy } from "./content/copy";
import { sectionWord } from "./content/section-words";
import { trainerTheme } from "./model/trainer-theme";
import type { LiveTrainingDetailVM } from "./model/types";
import { LiveReadmeBands, LiveReadmeMain, liveReadmeNav } from "./readme/live-readme-sections";
import { parseLiveReadme } from "./readme/parse-live-readme";
import { BookingCard } from "./sections/booking-card";
import {
  AboutBlock,
  ActivitiesBlock,
  AudienceBlock,
  AxesBlock,
  CertificatesSection,
  InstructorBlock,
  MethodBlock,
  ObjectivesBlock,
} from "./sections/detail-sections";
import { LiveDetailMotion } from "./sections/live-detail-motion";
import { LiveSpotlight } from "./sections/live-spotlight";
import { RecordingsSection } from "./sections/recordings-section";
import { RegisterBand } from "./sections/register-band";
import { LiveTrainingJsonLd } from "./seo/json-ld";

/**
 * `/live/{slug}`: cinematic hero → (about, objectives, audience, axes, activities, method, trainer |
 * sticky booking card) → certificates → FAQ → register band. Same frame as the course page, so the
 * section nav and sticky card behave identically. When the training has a README (edited in the admin
 * studio), its sections replace the structured `details` between the hero and the register band.
 *
 * Cinematic: the whole page is forced dark and wears the trainer's palette (`trainerTheme`: سهل →
 * burgundy, ثابت → gold), set once on `<main>` so the accent, bands and booking card follow it;
 * `LiveDetailMotion` adds the scroll parallax and section reveals.
 */
export function LiveTrainingDetailPage({ training }: { training: LiveTrainingDetailVM }) {
  const { details } = training;
  const theme = trainerTheme(training);
  const readme = training.readme ? parseLiveReadme(training.readme) : null;
  const sections: SectionNavItem[] = readme ? liveReadmeNav(readme) : [
    { id: "about", label: detailCopy.nav.about },
    details.objectives.length > 0 ? { id: "objectives", label: detailCopy.nav.objectives } : null,
    details.audience.items.length > 0 ? { id: "audience", label: detailCopy.nav.audience } : null,
    details.axes.items.length > 0 ? { id: "curriculum", label: detailCopy.nav.curriculum } : null,
    details.method.length > 0 ? { id: "method", label: detailCopy.nav.method } : null,
    { id: "instructor", label: detailCopy.nav.instructor },
    details.certificates.length > 0 || details.features.length > 0
      ? { id: "certificate", label: detailCopy.nav.certificate }
      : null,
    details.faqs.length > 0 ? { id: "faq", label: detailCopy.nav.faq } : null,
  ].filter((item) => item !== null);
  const nav = training.recordings.length > 0 ? [...sections, { id: "recordings", label: detailCopy.nav.recordings }] : sections;

  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} data-theme="dark" style={theme?.vars} className="live-stage text-fg outline-none">
        <div className="ma-container pt-6">
          <Breadcrumbs
            items={[
              { name: "الرئيسية", href: routes.home },
              { name: livePageCopy.title, href: routes.live },
              { name: training.title, href: routes.liveTraining(training.catalogSlug) },
            ]}
          />
        </div>
        <LiveSpotlight
          training={training}
          variant="detail"
          theme={theme}
          footer={<AskAdvisorBlock type="live_diploma" slug={training.catalogSlug} title={training.title} className="mt-8 md:max-xl:max-w-none" />}
          actions={
            training.brochureUrl ? (
              <a
                href={training.brochureUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ma-btn ma-btn--ghost ma-btn--lg"
              >
                <FileText aria-hidden="true" className="size-4" />
                {detailCopy.brochure}
              </a>
            ) : null
          }
        />

        <div className="mt-10">
          <SectionNav items={nav} />
        </div>

        <div className="live-columns ma-container grid gap-12 py-12 md:py-16 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16">
          <div className="flex min-w-0 flex-col gap-16">
            {/* Below the hero on phones, beside the content from `lg`. */}
            <div className="lg:hidden">
              <BookingCard training={training} id="booking" />
            </div>
            {readme ? (
              <LiveReadmeMain sections={readme} training={training} />
            ) : (
              <>
                <AboutBlock about={details.about} summary={training.summary} />
                <ObjectivesBlock objectives={details.objectives} />
                <AudienceBlock audience={details.audience} />
                <AxesBlock axes={details.axes} />
                <ActivitiesBlock activities={details.activities} />
                <MethodBlock method={details.method} />
                <InstructorBlock training={training} />
              </>
            )}
          </div>
          <StickySidebar>
            <BookingCard training={training} />
          </StickySidebar>
        </div>

        {readme ? (
          <LiveReadmeBands sections={readme} />
        ) : (
          <>
            <CertificatesSection details={details} />
            <FaqSection faqs={details.faqs} title={detailCopy.faqTitle} backdrop={<OutlineWord text={sectionWord("faq")} />} />
          </>
        )}
        <RecordingsSection recordings={training.recordings} />
        <RegisterBand training={training} />
        <LiveDetailMotion />
      </main>
      <SiteFooter />
      <LiveTrainingJsonLd training={training} />
    </>
  );
}
