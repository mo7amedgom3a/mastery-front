import { ButtonLink } from "@/components/ui/button";
import { b2bCopy } from "@/features/business/content/b2b";

import { BusinessDashboardPreview } from "./business-dashboard-preview";

/**
 * Companies banner: the pitch in brief beside a preview of the training dashboard. The expert-card
 * backdrop was removed: experts already appear in the hero and the experts section (BUG-009, BUG-010).
 * The request form itself lives on `/business`.
 */
export function BusinessSection() {
  const { banner } = b2bCopy;
  return (
    <section id="business" aria-labelledby="business-title" data-theme="dark" data-landing-surface="feature" className="cv-auto overflow-x-clip bg-surface-alt text-fg">
      <div className="relative isolate overflow-hidden">
        <div className="ma-container ma-section grid gap-10 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="flex max-w-[36rem] flex-col items-start gap-6 short:gap-4">
            <span className="ma-tag ma-tag--coral">{b2bCopy.label}</span>
            <h2 id="business-title" className="t-section m-0">
              {banner.title}
            </h2>
            <p className="t-lead m-0">{banner.lead}</p>
            <ul className="m-0 flex w-full list-none flex-col p-0">
              {b2bCopy.benefits.map((benefit) => (
                <li key={benefit.title} className="flex flex-col gap-1 border-t border-line py-4 short:py-3">
                  <span className="font-bold">{benefit.title}</span>
                  <span className="text-fg-muted">{benefit.body}</span>
                </li>
              ))}
            </ul>
            <ButtonLink href={banner.action.href} variant="primary" size="lg">
              {banner.action.label}
            </ButtonLink>
          </div>
          <BusinessDashboardPreview />
        </div>
      </div>
    </section>
  );
}
