import type { Metadata } from "next";

import { routes } from "@/config/routes";
import { baseOpenGraph } from "@/config/site";
import { featuresPageCopy as copy } from "@/features/platform-features/content/features";
import { FeaturesPage } from "@/features/platform-features/features-page";

// Static copy; revalidated only because the shared header and footer read the catalog menu.
export const revalidate = 3600;

export const metadata: Metadata = {
  title: copy.metaTitle,
  description: copy.description,
  alternates: { canonical: routes.features, languages: { ar: routes.features, "x-default": routes.features } },
  openGraph: { ...baseOpenGraph, url: routes.features, title: copy.metaTitle, description: copy.description },
};

export default function FeaturesRoute() {
  return <FeaturesPage />;
}
