import { getSiteUrl } from "@/config/env";
import { routes } from "@/config/routes";
import { JsonLd, breadcrumbList, organizationRef } from "@/lib/seo/json-ld";

import type { ExpertVM } from "../model/types";

/** The profile as a ProfilePage about a top-level Person entity, plus its breadcrumb trail. */
export function ExpertJsonLd({ expert }: { expert: ExpertVM }) {
  const siteUrl = getSiteUrl();
  const url = `${siteUrl}${expert.href}`;
  const { roles } = expert;
  // Fields, then skills, then curated tags: what the page's «المجالات والمهارات» section shows.
  const knowsAbout = [...new Set([...expert.fields.map((field) => field.name), ...expert.topics, ...expert.tags])];
  const topics = knowsAbout.length > 0 ? knowsAbout : expert.specialties;

  const { official } = expert;
  const personId = official?.personId ?? `${url}#person`;
  const sameAs = [...new Set([...(official?.sameAs ?? []), ...expert.socials.map((link) => link.href)])];
  const jobTitle = (official && expert.title) || roles.join(" و");

  const person = {
    "@type": "Person",
    "@id": personId,
    name: expert.name,
    ...(official ? { alternateName: official.alternateNames } : {}),
    url,
    ...(expert.avatar ? { image: expert.avatar } : {}),
    ...(expert.summary ? { description: expert.summary } : {}),
    ...(jobTitle ? { jobTitle } : {}),
    ...(topics.length > 0 ? { knowsAbout: topics } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    worksFor: organizationRef(),
  };

  return (
    <JsonLd
      graph={[
        {
          "@type": "ProfilePage",
          "@id": `${url}#profile`,
          url,
          name: expert.name,
          inLanguage: "ar",
          isPartOf: { "@id": `${siteUrl}/#website` },
          mainEntity: { "@id": personId },
        },
        person,
        breadcrumbList([
          { name: "الرئيسية", item: `${siteUrl}/` },
          { name: "الخبراء", item: `${siteUrl}${routes.section("experts")}` },
          { name: expert.name, item: url },
        ]),
      ]}
    />
  );
}
