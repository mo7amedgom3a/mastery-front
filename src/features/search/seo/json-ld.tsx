import { getSiteUrl } from "@/config/env";
import type { Crumb } from "@/components/ui/breadcrumbs";
import { routes } from "@/config/routes";
import { breadcrumbList } from "@/lib/seo/json-ld";

import type { ResultCardVM } from "../model/types";

/** Escapes `<` so user-controlled strings can never close the script tag. */
function serialize(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

type SearchJsonLdProps = {
  /** Canonical path of this listing. */
  href: string;
  heading: string;
  cards: readonly ResultCardVM[];
  /** The trail shown at the top of the page. */
  crumbs: readonly Crumb[];
  /** Position of the first card in the whole list (1 on the first page). */
  start: number;
};

/** The listing as an ItemList (each card a link to its own page), and its breadcrumb trail. */
export function SearchJsonLd({ href, heading, cards, crumbs, start }: SearchJsonLdProps) {
  const siteUrl = getSiteUrl();
  const url = `${siteUrl}${href}`;

  const graph = [
    {
      "@type": "CollectionPage",
      "@id": `${url}#page`,
      url,
      name: heading,
      inLanguage: "ar",
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: cards.length,
        itemListElement: cards.map((card, index) => ({
          "@type": "ListItem",
          position: start + index,
          name: card.title,
          url: `${siteUrl}${card.href}`,
        })),
      },
    },
    breadcrumbList(crumbs.map((crumb) => ({ name: crumb.name, item: crumb.href === routes.home ? `${siteUrl}/` : `${siteUrl}${crumb.href}` }))),
  ];

  return (
    <script
      type="application/ld+json"
      // Safe: static structure, JSON-serialised and `<`-escaped above.
      dangerouslySetInnerHTML={{ __html: serialize({ "@context": "https://schema.org", "@graph": graph }) }}
    />
  );
}
