import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { FaqSection } from "@/features/landing/sections/faq-section";
import { JsonLd, faqPage } from "@/lib/seo/json-ld";

import type { CategoryGuide as Guide } from "../content/category-guides";

/** Under a field's results: what its courses teach, and the questions people ask before choosing one. */
export function CategoryGuide({ guide, heading }: { guide: Guide; heading: string }) {
  return (
    <>
      <section aria-labelledby="category-guide-title" className="ma-section ma-band">
        <div className="ma-container">
          <h2 id="category-guide-title" className="m-0 text-2xl leading-[1.4] font-bold md:text-3xl">
            عن {heading}
          </h2>
          <p className="m-0 mt-5 max-w-[68ch] text-lg leading-8 text-fg-muted">{guide.about}</p>
          <h3 className="m-0 mt-8 text-lg font-bold">موضوعات تغطيها الدورات</h3>
          <ul className="m-0 mt-4 flex list-none flex-wrap gap-2 p-0">
            {guide.topics.map((topic) => (
              <li key={topic} className="rounded-chip border border-line bg-surface px-3 py-1.5 text-sm">
                {topic}
              </li>
            ))}
          </ul>
          <p className="m-0 mt-8 max-w-[68ch] text-fg-muted">
            لا تعرف من أين تبدأ؟ يبني لك{" "}
            <AppLink href={routes.feature("learning-path")} className="ma-link">
              مخطِّط المسار الذكي
            </AppLink>{" "}
            خطة حسب هدفك ووقتك، وتستطيع التدرّب في{" "}
            <AppLink href={routes.feature("labs")} className="ma-link">
              مختبرات المحاكاة
            </AppLink>
            .
          </p>
        </div>
      </section>
      <FaqSection faqs={guide.faqs} id="category-faq" title={`أسئلة عن ${heading}`} />
      <JsonLd graph={[faqPage(guide.faqs)]} />
    </>
  );
}
