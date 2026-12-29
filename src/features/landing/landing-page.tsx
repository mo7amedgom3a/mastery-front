import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { PACKAGES_LISTED } from "@/config/catalog";
import type { ExpertCardVM } from "@/features/experts-directory/model";
import { plusPlan, type PlanVM } from "@/features/subscriptions/model/plans";
import { LiveSpotlightCarousel } from "@/features/live-training/sections/live-spotlight-carousel";

import { PersonalLandingProvider } from "./components/personal-landing";
import { fallbackFaqs } from "./content/faqs";
import { MAX_CARDS } from "./model/mappers";
import type { LandingData } from "./model/types";
import { AboutSection } from "./sections/about-section";
import { BusinessSection } from "./sections/business-section";
import { BundlesSection, ConsultationsSection, CoursesSection, DiplomasSection, PackagesSection } from "./sections/catalog-sections";
import { ExpertVideosSection } from "./sections/expert-videos-section";
import { ExpertsSection } from "./sections/experts-section";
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
        {/* QA UI/UX review: «كل طرق التعلّم» is the page's main section, after the hero and its
            numbers row (BUG-011). The expert-name ticker is hidden: experts already appear in the hero
            and the experts section (BUG-009). Re-enable by restoring <ExpertsTicker /> here. */}
        <HeroSection plusHref={plusPlan(plans)?.href} />
        <StatsSection stats={data.stats} />
        <OfferingsSection />
        <LiveSpotlightCarousel trainings={data.liveTrainings} />
        <LabsShowcaseSection />
        <ExpertVideosSection />
        {/* One default order for everyone (founders first); each visitor's own order replaces it in the browser. */}
        <PersonalLandingProvider>
          <CoursesSection courses={data.courses} total={data.coursesTotal} filters={data.courseFilters} />
          <DiplomasSection diplomas={data.diplomas} filters={data.diplomaFilters} />
          {PACKAGES_LISTED ? <PackagesSection packages={data.packages} filters={data.packageFilters} /> : null}
          <ConsultationsSection consultations={data.consultations} filters={data.consultationFilters} />
          <BundlesSection bundles={data.bundles} filters={data.bundleFilters} />
        </PersonalLandingProvider>
        <AboutSection />
        <ExpertsSection instructorCount={instructorCount} directory={experts} />
        <PlansSection plans={plans} />
        <BusinessSection />
        <TestimonialsSection />
        <FaqSection faqs={faqs} />
        {/* «لنبدأ التعلّم اليوم» band hidden to shorten the page end (BUG-012). Restore <CtaBand /> to bring it back. */}
      </main>
      <SiteFooter />
      <LandingJsonLd courses={data.courses.slice(0, MAX_CARDS)} faqs={faqs} liveTraining={data.liveTrainings[0] ?? null} />
    </>
  );
}
