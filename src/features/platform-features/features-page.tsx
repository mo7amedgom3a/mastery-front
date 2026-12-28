import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { AppLink } from "@/components/ui/app-link";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ButtonLink } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { routes } from "@/config/routes";
import { FaqSection } from "@/features/landing/sections/faq-section";

import { featuresPageCopy as copy, platformFeatures } from "./content/features";
import { FeatureCards } from "./feature-cards";
import { FeaturesJsonLd } from "./seo/json-ld";

/** `/features`: what the platform offers, the ways to learn compared, and a page per feature. */
export function FeaturesPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="outline-none">
        <header className="border-b border-line bg-surface-alt text-fg">
          <div className="ma-container flex flex-col items-start pt-8 pb-12 md:pt-12 md:pb-16">
            <Breadcrumbs items={[{ name: "الرئيسية", href: routes.home }, { name: copy.crumb, href: routes.features }]} />
            <h1 className="t-section m-0 mt-8 max-w-[24ch]">{copy.title}</h1>
            <p className="t-lead m-0 mt-6 max-w-[62ch]">{copy.answer}</p>
            <div className="ma-cluster mt-8 gap-3">
              <ButtonLink href={routes.search} size="lg">
                تصفّح البرامج
              </ButtonLink>
              <ButtonLink href={routes.subscriptions} variant="secondary" size="lg">
                خطط الاشتراك
              </ButtonLink>
            </div>
          </div>
        </header>

        <Section aria-labelledby="features-title">
          <SectionHeader id="features-title" label="المزايا" title="أدوات تتعلّم بها" />
          <FeatureCards features={platformFeatures} />
        </Section>

        <Section tone="alt" aria-labelledby="styles-title">
          <SectionHeader id="styles-title" label="طرق التعلّم" title={copy.stylesTitle} />
          <div className="mt-10 overflow-x-auto rounded-panel border border-line bg-surface" role="region" aria-labelledby="styles-title" tabIndex={0}>
            <table className="w-full min-w-[40rem] border-collapse text-start">
              <thead>
                <tr className="border-b border-line-strong">
                  {["طريقة التعلّم", "كيف تتعلّم", "تناسب"].map((heading) => (
                    <th key={heading} scope="col" className="p-4 text-start text-sm font-bold text-fg-muted">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {copy.styles.map((style) => (
                  <tr key={style.name} className="border-b border-line last:border-b-0">
                    <th scope="row" className="p-4 text-start font-bold">
                      <AppLink href={style.href} className="ma-link">
                        {style.name}
                      </AppLink>
                    </th>
                    <td className="p-4 text-fg-muted">{style.how}</td>
                    <td className="p-4 text-fg-muted">{style.fit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <FaqSection faqs={copy.faqs} id="features-faq" title="أسئلة عن المنصة" />
      </main>
      <SiteFooter />
      <FeaturesJsonLd />
    </>
  );
}
