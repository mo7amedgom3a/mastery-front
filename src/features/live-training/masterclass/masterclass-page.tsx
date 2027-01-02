import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { FaqSection } from "@/features/landing/sections/faq-section";
import { youtubeId } from "@/lib/youtube";

import { OutlineWord } from "../components/outline-word";
import { detailCopy } from "../content/copy";
import { sectionWord } from "../content/section-words";
import type { LiveTrainingDetailVM } from "../model/types";
import { parseLiveReadme, type LiveSection } from "../readme/parse-live-readme";
import { RecordingsSection } from "../sections/recordings-section";
import { RegisterBand } from "../sections/register-band";
import { LiveTrainingJsonLd } from "../seo/json-ld";
import { masterclassContent } from "./content";
import { MasterclassMotion } from "./motion/masterclass-motion";
import { BonusStack, MethodBand } from "./sections/bonus-stack";
import { DayAgenda } from "./sections/day-agenda";
import { JourneyRoadmap } from "./sections/journey-roadmap";
import { MasterclassFilm } from "./sections/masterclass-film";
import { MasterclassHero } from "./sections/masterclass-hero";
import { MasterclassReadmeSection } from "./sections/masterclass-readme";
import { MobileBookBar } from "./sections/mobile-book-bar";
import { OfferSection } from "./sections/offer-section";
import { OutcomesCompare } from "./sections/outcomes-compare";
import { ChallengesQuote, ExpertCards, hasExperts, isStory, StorySplit } from "./sections/readme-showcase";

/** README sections that open the page (before the roadmap) and the one that closes it. */
const HEAD = ["about", "market", "objectives", "challenges"];
const TAIL = ["faq"];
/** README sections the custom-coded parts replace (only when the diploma has masterclass content). */
const REPLACED = new Set(["curriculum", "includes", "certificate"]);

/**
 * `/live/{slug}` in the masterclass layout (`marketing.layout = "masterclass"`): a forced-dark
 * cinematic page in the Mastery design-kit colours (`masterclass.css`).
 *
 * hero → intro film → README opening (about, market stats, objectives as an animated before/after,
 * challenges as a pull quote) → journey roadmap → day-by-day agenda → methodology → the rest of the
 * README (celebration, outcomes, experts as cards, audience …) → bonus stack → offer + booking → FAQ →
 * register band.
 *
 * The custom parts read `masterclass/content` by slug; a diploma without content there still gets the
 * hero, the README sections and the offer. Copy edits in the admin studio's README keep working.
 */
export function MasterclassPage({ training }: { training: LiveTrainingDetailVM }) {
  const content = masterclassContent(training.catalogSlug);
  const sections = training.readme ? parseLiveReadme(training.readme) : [];
  const kept = sections.filter((section) => !(content && REPLACED.has(section.id)));
  const head = kept.filter((section) => HEAD.includes(section.id));
  const tail = kept.filter((section) => TAIL.includes(section.id));
  const middle = kept.filter((section) => !HEAD.includes(section.id) && !TAIL.includes(section.id));
  const tones = Object.fromEntries((content?.hero.trainers ?? []).map((trainer) => [trainer.name, trainer.tone]));
  // Sections with a custom-coded layout of their README content; anything else keeps the shared one.
  const renderOne = (section: LiveSection) => {
    if (content && section.id === "objectives") return <OutcomesCompare key={section.id} section={section} outcomes={content.outcomes} />;
    if (content && section.id === "challenges") return <ChallengesQuote key={section.id} section={section} />;
    if (content && section.id === "instructor" && hasExperts(section)) return <ExpertCards key={section.id} section={section} tones={tones} />;
    if (isStory(section)) return <StorySplit key={section.id} section={section} />;
    return <MasterclassReadmeSection key={section.id} section={section} training={training} />;
  };
  const render = (list: LiveSection[]) => list.map(renderOne);
  const videoId = youtubeId(training.trailerEmbedUrl);

  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} data-theme="dark" className="live-stage mc-page text-fg outline-none">
        <MasterclassHero training={training} content={content} filmLink={Boolean(content && videoId)} />
        {content && videoId ? (
          <MasterclassFilm
            videoId={videoId}
            title={training.title}
            film={content.film}
            speakers={content.hero.trainers}
            ctaLabel={training.scheduled ? "احجز مقعدك الآن" : detailCopy.registerNext}
          />
        ) : null}
        {render(head)}
        {content ? (
          <>
            <JourneyRoadmap journey={content.journey} />
            <DayAgenda agenda={content.agenda} />
            <MethodBand method={content.method} />
          </>
        ) : null}
        {render(middle)}
        {content ? <BonusStack bonuses={content.bonuses} /> : null}
        <OfferSection training={training} content={content} />
        {tail.length > 0 ? render(tail) : <FaqSection faqs={training.details.faqs} title={detailCopy.faqTitle} backdrop={<OutlineWord text={sectionWord("faq")} />} />}
        <RecordingsSection recordings={training.recordings} />
        <RegisterBand training={training} />
        <MobileBookBar price={training.price} label={training.scheduled ? "احجز مقعدك" : detailCopy.registerNext} />
        <MasterclassMotion />
      </main>
      <SiteFooter />
      <LiveTrainingJsonLd training={training} />
    </>
  );
}
