import { ButtonLink } from "@/components/ui/button";
import { ClientLogoBelt } from "@/features/business/components/client-logo-belt";
import { b2bCopy } from "@/features/business/content/b2b";

import { BusinessCardsScene, type DeckExpert } from "../components/business-cards-scene";
import { studioLineup } from "../content/experts";

/**
 * The expert deck: the experts section's studio line-up (256 px files next to the 480 px ones)
 * plus the Sales Academy trainers who have no studio portrait yet (their flat-colour photos from
 * public/business/sales/experts).
 */
const deck: readonly DeckExpert[] = [
  ...studioLineup.map((expert) => ({
    id: expert.id,
    name: expert.name,
    field: expert.field,
    src: expert.image.replace(/-480\.webp$/, "-256.webp"),
    color: expert.color,
  })),
  { id: "mohamed-fadda", name: "أ. محمد فضة", field: "خبير المبيعات وخدمة العملاء", src: "/business/sales/experts/mohamed-fadda.jpg", color: "green" },
  { id: "zaid-alyaish", name: "أ. زيد اليعيش", field: "خبير المبيعات وخدمة العملاء", src: "/business/sales/experts/zaid-alyaish.jpg", color: "yellow" },
  { id: "amr-alnajjar", name: "أ. عمرو النجار", field: "خبير المبيعات وخدمة العملاء", src: "/business/sales/experts/amr-alnajjar.jpg", color: "teal" },
];

/**
 * Companies banner: the pitch in brief beside an animated scene in the «كل طرق التعلّم» style
 * (team dashboard, report, certificate and a deck of expert cards, see business-cards-scene.tsx),
 * then the client-logo belt. The request form itself lives on `/business`.
 */
export function BusinessSection() {
  const { banner } = b2bCopy;
  return (
    <section id="business" aria-labelledby="business-title" data-theme="dark" data-landing-surface="feature" className="cv-auto overflow-x-clip bg-surface-alt text-fg">
      <div className="ma-container ma-section grid items-center gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] md:gap-14">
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
        <BusinessCardsScene experts={deck} color="teal" />
      </div>
      <div className="border-t border-line pt-8 pb-12 md:pb-16">
        <p className="ma-container mt-0 mb-4 text-center text-sm font-bold text-fg-muted">شركات تثق بماستري لتدريب فرقها</p>
        <ClientLogoBelt />
      </div>
    </section>
  );
}
