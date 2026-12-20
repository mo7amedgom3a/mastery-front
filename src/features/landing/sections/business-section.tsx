import { ButtonLink } from "@/components/ui/button";
import { b2bCopy } from "@/features/business/content/b2b";

import { ClientLogoBelt } from "@/features/business/components/client-logo-belt";

import { BusinessExpertsGroup } from "../components/business-experts-group";

/**
 * Companies banner: the pitch in brief beside a group picture of Mastery experts (Dr. Thabet Hegazy
 * and Dr. Sahl Mahdi in front), then the client-logo belt in the Sales Academy style. The training
 * dashboard preview that sat here (business-dashboard-preview.tsx) is no longer shown. The request
 * form itself lives on `/business`.
 */
export function BusinessSection() {
  const { banner } = b2bCopy;
  return (
    <section id="business" aria-labelledby="business-title" data-theme="dark" data-landing-surface="feature" className="cv-auto overflow-x-clip bg-surface-alt text-fg">
      <div className="relative isolate overflow-hidden">
        <div className="ma-container ma-section grid items-center gap-10 pb-0! md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="flex max-w-[36rem] flex-col items-start gap-6 short:gap-4 md:pb-12">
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
          <BusinessExpertsGroup className="max-md:-mx-4 max-md:w-[calc(100%+2rem)] md:self-end" />
        </div>
        <div className="border-t border-line pt-8 pb-12 md:pb-16">
          <p className="ma-container mt-0 mb-4 text-center text-sm font-bold text-fg-muted">شركات تثق بماستري لتدريب فرقها</p>
          <ClientLogoBelt />
        </div>
      </div>
    </section>
  );
}
