import type { Metadata } from "next";

import { getSiteUrl } from "@/config/env";
import { routes } from "@/config/routes";
import { baseOpenGraph } from "@/config/site";
import { LabsHub } from "@/features/labs/components/labs-hub";
import { findFeature } from "@/features/platform-features/content/features";
import { JsonLd, breadcrumbList, webPage } from "@/lib/seo/json-ld";

const title = "المختبرات العملية: تعلّم بالمحاكاة";
const description =
  "جرّب مختبرات ماستري العملية: محاكاة لمواقف عمل حقيقية في المبيعات والتسويق والمالية والحوكمة والموارد البشرية، بقراراتك أنت وتقييم فوري لكل مهارة.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: routes.labs, languages: { ar: routes.labs, "x-default": routes.labs } },
  openGraph: { ...baseOpenGraph, url: routes.labs, title, description },
};

export default function LabsRoute() {
  const siteUrl = getSiteUrl();
  const url = `${siteUrl}${routes.labs}`;
  return (
    <>
      <LabsHub />
      <JsonLd
        graph={[
          { ...webPage({ url, name: title, description }), abstract: findFeature("labs")?.answer },
          breadcrumbList([
            { name: "الرئيسية", item: `${siteUrl}/` },
            { name: "المختبرات العملية", item: url },
          ]),
        ]}
      />
    </>
  );
}
