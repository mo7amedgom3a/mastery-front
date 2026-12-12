import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import type { ExpertCardVM } from "@/features/experts-directory/model";
import type { PlanVM } from "@/features/subscriptions/model/plans";
import { LiveSpotlightCarousel } from "@/features/live-training/sections/live-spotlight-carousel";

import { fallbackFaqs } from "./content/faqs";
import { MAX_CARDS } from "./model/mappers";
import type { LandingData } from "./model/types";
import { AboutSection } from "./sections/about-section";
import { BusinessSection } from "./sections/business-section";
import { BundlesSection, ConsultationsSection, CoursesSection, DiplomasSection, PackagesSection } from "./sections/catalog-sections";
import { CtaBand } from "./sections/cta-band";
import { ExpertVideosSection } from "./sections/expert-videos-section";
import { ExpertsSection } from "./sections/experts-section";
import { ExpertsTicker } from "./sections/experts-ticker";
import { FaqSection } from "./sections/faq-section";
import { HeroSection } from "./sections/hero-section";
import { LabsShowcaseSection } from "./sections/labs-showcase-section";
import { OfferingsSection } from "./sections/offerings-section";
import { PlansSection } from "./sections/plans-section";
import { StatsSection } from "./sections/stats-section";
import { TestimonialsSection } from "./sections/testimonials-section";
import { LandingJsonLd } from "./seo/json-ld";

/**
 * Pure composition: sections are fed by view models. The catalog rails are client components so
 * their filter chips work without a round trip; everything else renders on the server.
 */
export function LandingPage({
  data,
  experts = [],
  plans = [],
}: {
  data: LandingData;
  experts?: readonly ExpertCardVM[];
  /** Subscription plans; the plans section is skipped when there are none (API down). */
  plans?: PlanVM[];
}) {
  // One or two usable CMS answers make a thin FAQ block; the curated list is better for visitors
  // and for the FAQPage markup that mirrors it.
  const faqs = data.faqs.length >= 2 ? data.faqs : fallbackFaqs;
  const instructorCount = data.stats.find((stat) => stat.key === "instructors")?.value ?? null;

  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="landing-page outline-none">
        {/* Opening run: one continuous stack — hero, live banner, stats and ticker. Backgrounds and
            the stats/ticker rules carry the separation; no page-colour gutters between them. */}
        <HeroSection />
        <LiveSpotlightCarousel trainings={data.liveTrainings} />
        <StatsSection stats={data.stats} />
        <ExpertsTicker />
        <OfferingsSection />
        <LabsShowcaseSection />
        <ExpertVideosSection />
        <CoursesSection courses={data.courses} total={data.coursesTotal} filters={data.courseFilters} />
        <DiplomasSection diplomas={data.diplomas} filters={data.diplomaFilters} />
        <PackagesSection packages={data.packages} filters={data.packageFilters} />
        <ConsultationsSection consultations={data.consultations} filters={data.consultationFilters} />
        <BundlesSection bundles={data.bundles} filters={data.bundleFilters} />
        <AboutSection />
        <ExpertsSection instructorCount={instructorCount} directory={experts} />
        <PlansSection plans={plans} />
        <BusinessSection />
        <TestimonialsSection />
        <FaqSection faqs={faqs} />
        <CtaBand />
      </main>
      <SiteFooter />
      <LandingJsonLd courses={data.courses.slice(0, MAX_CARDS)} faqs={faqs} liveTraining={data.liveTrainings[0] ?? null} />
    </>
  );
}
