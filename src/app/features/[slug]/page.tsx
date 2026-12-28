import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { routes } from "@/config/routes";
import { baseOpenGraph } from "@/config/site";
import { findFeature, platformFeatures } from "@/features/platform-features/content/features";
import { FeaturePage } from "@/features/platform-features/feature-page";

export const revalidate = 3600;
export const dynamicParams = false;

export function generateStaticParams() {
  return platformFeatures.map((feature) => ({ slug: feature.slug }));
}

export async function generateMetadata({ params }: PageProps<"/features/[slug]">): Promise<Metadata> {
  const feature = findFeature((await params).slug);
  if (!feature) return {};
  const href = routes.feature(feature.slug);
  return {
    title: feature.metaTitle,
    description: feature.description,
    alternates: { canonical: href, languages: { ar: href, "x-default": href } },
    openGraph: { ...baseOpenGraph, url: href, title: feature.metaTitle, description: feature.description },
  };
}

export default async function FeatureRoute({ params }: PageProps<"/features/[slug]">) {
  const feature = findFeature((await params).slug);
  if (!feature) notFound();
  return <FeaturePage feature={feature} />;
}
