import { getSiteUrl } from "@/config/env";
import { routes } from "@/config/routes";
import { JsonLd, breadcrumbList, faqPage, itemList, organizationRef, webPage } from "@/lib/seo/json-ld";

import { featuresPageCopy, platformFeatures, type PlatformFeature } from "../content/features";

/** `/features`: WebPage + the features as an ItemList + FAQ + breadcrumb trail. */
export function FeaturesJsonLd() {
  const siteUrl = getSiteUrl();
  const url = `${siteUrl}${routes.features}`;
  return (
    <JsonLd
      graph={[
        webPage({ url, name: featuresPageCopy.metaTitle, description: featuresPageCopy.description }),
        itemList(
          "مزايا منصة ماستري أكاديمي",
          platformFeatures.map((feature) => ({ name: feature.label, url: `${siteUrl}${routes.feature(feature.slug)}` })),
        ),
        faqPage(featuresPageCopy.faqs),
        breadcrumbList([
          { name: "الرئيسية", item: `${siteUrl}/` },
          { name: featuresPageCopy.crumb, item: url },
        ]),
      ]}
    />
  );
}

/** One feature: WebPage about a Service of the academy + FAQ + breadcrumb trail. */
export function FeatureJsonLd({ feature }: { feature: PlatformFeature }) {
  const siteUrl = getSiteUrl();
  const url = `${siteUrl}${routes.feature(feature.slug)}`;
  return (
    <JsonLd
      graph={[
        { ...webPage({ url, name: feature.title, description: feature.description }), mainEntity: { "@id": `${url}#service` } },
        {
          "@type": "Service",
          "@id": `${url}#service`,
          name: feature.label,
          url,
          description: feature.answer,
          provider: organizationRef(),
          audience: { "@type": "Audience", audienceType: "المتعلّمون والمهنيون الناطقون بالعربية" },
        },
        faqPage(feature.faqs),
        breadcrumbList([
          { name: "الرئيسية", item: `${siteUrl}/` },
          { name: featuresPageCopy.crumb, item: `${siteUrl}${routes.features}` },
          { name: feature.label, item: url },
        ]),
      ]}
    />
  );
}
