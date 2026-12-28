import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { brandBg } from "@/components/ui/brand-colors";
import { ButtonLink } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { routes } from "@/config/routes";
import { FaqSection } from "@/features/landing/sections/faq-section";
import { cn } from "@/lib/cn";

import { featuresPageCopy, findFeature, type PlatformFeature } from "./content/features";
import { FeatureCards } from "./feature-cards";
import { FeatureJsonLd } from "./seo/json-ld";

/** `/features/{slug}`: the definition first (what answer engines quote), then what it does, how it works and the FAQ. */
export function FeaturePage({ feature }: { feature: PlatformFeature }) {
  const related = feature.related.flatMap((slug) => findFeature(slug) ?? []);
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="outline-none">
        <header className="border-b border-line bg-surface-alt text-fg">
          <div className="ma-container flex flex-col items-start pt-8 pb-12 md:pt-12 md:pb-16">
            <Breadcrumbs
              items={[
                { name: "الرئيسية", href: routes.home },
                { name: featuresPageCopy.crumb, href: routes.features },
                { name: feature.label, href: routes.feature(feature.slug) },
              ]}
            />
            <span className={cn("mt-8 rounded-full px-3 py-1 text-sm font-bold text-ink", brandBg[feature.color])}>{feature.label}</span>
            <h1 className="t-section m-0 mt-5 max-w-[26ch]">{feature.title}</h1>
            <p className="t-lead m-0 mt-6 max-w-[62ch]">{feature.answer}</p>
            <div className="ma-cluster mt-8 gap-3">
              <ButtonLink href={feature.cta.href} size="lg">
                {feature.cta.label}
              </ButtonLink>
              <ButtonLink href={routes.subscriptions} variant="secondary" size="lg">
                خطط الاشتراك
              </ButtonLink>
            </div>
          </div>
        </header>

        <Section aria-labelledby="capabilities-title">
          <SectionHeader id="capabilities-title" label="المزايا" title={`ماذا يقدّم لك ${feature.label}؟`} />
          <ul className="m-0 mt-10 grid list-none gap-x-10 gap-y-8 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {feature.capabilities.map((item) => (
              <li key={item.title} className="border-t border-line-strong pt-5">
                <h3 className="m-0 text-lg font-bold">{item.title}</h3>
                <p className="m-0 mt-2 text-fg-muted">{item.body}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section tone="alt" aria-labelledby="steps-title">
          <SectionHeader id="steps-title" label="الخطوات" title="كيف تبدأ؟" />
          <ol className="m-0 mt-10 grid list-none gap-px overflow-hidden rounded-panel border border-line bg-line p-0 sm:grid-cols-2 lg:grid-cols-4">
            {feature.steps.map((step, index) => (
              <li key={step.title} className="flex flex-col gap-3 bg-surface-alt p-6">
                <span className="text-sm font-bold text-accent" aria-hidden="true">
                  {index + 1}
                </span>
                <h3 className="m-0 text-xl font-bold">{step.title}</h3>
                <p className="m-0 text-fg-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </Section>

        <FaqSection faqs={feature.faqs} id="feature-faq" title={`أسئلة عن ${feature.label}`} />

        <Section tone="alt" aria-labelledby="related-title">
          <SectionHeader id="related-title" label="مزايا المنصة" title="مزايا مرتبطة" />
          <FeatureCards features={related} />
        </Section>
      </main>
      <SiteFooter />
      <FeatureJsonLd feature={feature} />
    </>
  );
}
