import Image from "next/image";

import { ClickToPlayVideo } from "@/components/content/click-to-play-video";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { CtaBand } from "@/features/landing/sections/cta-band";
import { FaqSection } from "@/features/landing/sections/faq-section";
import type { OfferPlan } from "@/features/subscriptions/model/plan-offer";

import { ContentBlocks } from "./content-blocks";
import { FactTiles } from "./fact-tiles";
import { MobileBuyBar, PURCHASE_END_ID, PURCHASE_TOP_ID } from "./mobile-buy-bar";
import { PreviewScrollBridge } from "./preview-scroll-bridge";
import { SectionNav, type SectionNavItem } from "./section-nav";
import { StickySidebar } from "./sticky-sidebar";
import { StudioBanner } from "./studio-banner";
import { kindLabel } from "../content/copy";
import { productFaqs } from "../content/faqs";
import type { ProductDetailData } from "../model/types";
import { AboutSection } from "../sections/about-section";
import { BenefitsSection } from "../sections/benefits-section";
import { CertificateSection } from "../sections/certificate-section";
import { CurriculumSection } from "../sections/curriculum-section";
import { DetailHero } from "../sections/detail-hero";
import { InstructorSection } from "../sections/instructor-section";
import { PersonalizedRail } from "../sections/personalized-rail";
import { RelatedRail, SIMILAR_RAIL_COPY } from "../sections/product-rails";
import { PurchaseCard } from "../sections/purchase-card";
import { TopicsSection } from "../sections/topics-section";
import { ProductJsonLd } from "../seo/json-ld";

export function ProductDetailView({
  data,
  preview = false,
  offerPlans,
}: {
  data: ProductDetailData;
  preview?: boolean;
  /** Plans for the "subscribe instead" card, next to the price. */
  offerPlans?: readonly OfferPlan[];
}) {
  const { product, related, recommended } = data;
  const noun = kindLabel[product.kind];
  const faqs = productFaqs(product.kind, product.recordingOf);

  const hasStudioContent = Boolean(product.content && product.content.length > 0);

  // Derive nav items: if studio content exists, map each H2 section
  const contentNavItems: SectionNavItem[] = (product.content ?? [])
    .filter((s) => s.heading)
    .map((s) => ({ id: s.id, label: s.heading! }));

  const nav: SectionNavItem[] = [
    ...(contentNavItems.length > 0
      ? contentNavItems
      : (product.sections.length > 0 || product.readme)
        ? [{ id: "about", label: `عن ال${noun}` }]
        : []),
    product.curriculum.length > 0 ? { id: "curriculum", label: `محتوى ال${noun}` } : null,
    product.trainers.length > 0 ? { id: "instructor", label: "المدرب" } : null,
    { id: "certificate", label: "الشهادة" },
    { id: "faq", label: "الأسئلة الشائعة" },
  ].filter((item): item is SectionNavItem => item !== null);

  const introPoster = product.introVideo?.poster ?? product.image;

  const shopSource = {
    id: product.id,
    title: product.title,
    href: product.href,
    image: product.image,
    price: product.price,
    priceAmount: product.priceAmount,
  };

  return (
    <>
      {preview ? <PreviewScrollBridge /> : null}
      <SiteHeader />
      {/* pb on phones: room for the fixed buy bar so it never covers the footer. */}
      <main id="main" tabIndex={-1} className="pb-24 outline-none lg:pb-0">
        <DetailHero product={product} />

        <div className="mt-10">
          <SectionNav items={nav} />
        </div>

        <div className="ma-container grid gap-12 py-12 md:py-16 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16">
          <div className="flex min-w-0 flex-col gap-16">
            {product.banner ? <StudioBanner banner={product.banner} /> : null}

            {product.introVideo ? (
              <ClickToPlayVideo
                embedUrl={product.introVideo.embedUrl}
                title={product.introVideo.title}
                duration={product.introVideo.duration}
                poster={
                  introPoster ? (
                    <Image
                      src={introPoster}
                      alt=""
                      fill
                      sizes="(min-width: 1200px) 760px, (min-width: 1024px) 60vw, 100vw"
                      className="object-cover"
                    />
                  ) : null
                }
              />
            ) : null}

            {/* Phones: compact facts under the video (the hero shows them large from `md`). */}
            <FactTiles product={product} size="sm" className={product.introVideo ? "-mt-10 md:hidden" : "md:hidden"} />

            {/* Below the video on phones, beside the content from `lg`. */}
            <div id={PURCHASE_TOP_ID} className="lg:hidden">
              <PurchaseCard product={product} preview={preview} offerPlans={offerPlans} />
            </div>

            {hasStudioContent && product.content ? (
              <ContentBlocks sections={product.content} />
            ) : (
              <AboutSection sections={product.sections} readme={product.readme} title={`عن ال${noun}`} />
            )}

            <CurriculumSection units={product.curriculum} title={`محتوى ال${noun}`} />
            <InstructorSection trainers={product.trainers} />
            <TopicsSection topics={product.topics} />

            {/* Phones: pay again at the end of the details. */}
            <div id={PURCHASE_END_ID} className="lg:hidden">
              <PurchaseCard product={product} preview={preview} />
            </div>
          </div>

          <StickySidebar>
            <PurchaseCard product={product} preview={preview} offerPlans={offerPlans} />
          </StickySidebar>
        </div>

        <CertificateSection />
        <BenefitsSection />
        <RelatedRail cards={related} />
        {/* Behaviour-based for visitors with a history (account or browser), else similar programmes. */}
        <PersonalizedRail
          fallback={recommended}
          fallbackCopy={SIMILAR_RAIL_COPY}
          exclude={[`${product.kind}:${product.id}`, ...related.map((card) => card.key)]}
          surface="recommended"
        />
        <FaqSection faqs={faqs} title={`أسئلة شائعة عن ال${noun}`} />
        <CtaBand />
      </main>
      <SiteFooter />
      {!preview ? <MobileBuyBar kind={product.kind} source={shopSource} /> : null}
      {!preview ? <ProductJsonLd product={product} faqs={faqs} /> : null}
    </>
  );
}
