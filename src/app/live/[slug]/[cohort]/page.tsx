import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getLiveTrainingDetail } from "@/features/live-training/api/get-live-trainings";
import { LiveTrainingDetailPage } from "@/features/live-training/live-training-detail-page";
import { MasterclassPage } from "@/features/live-training/masterclass/masterclass-page";
import { toPlainText } from "@/lib/format";

/*
 * `/live/{slug}/{cohort number}`: one cohort's own page. Each cohort has its own title, cover, price and details; the
 * diploma's main page shows one of them, so this is where a buyer reads about another cohort that is on sale. Search
 * engines get the main page (canonical).
 */

// Same cache rules as the main page; both are refreshed by the `live-trainings` tag.
export const revalidate = 300;

export function generateStaticParams(): never[] {
  return [];
}

async function load({ params }: PageProps<"/live/[slug]/[cohort]">) {
  const { slug, cohort } = await params;
  return /^[1-9]\d{0,5}$/.test(cohort) ? getLiveTrainingDetail(slug, Number(cohort)) : null;
}

export async function generateMetadata(props: PageProps<"/live/[slug]/[cohort]">): Promise<Metadata> {
  const training = await load(props);
  if (!training) return {};
  const { cohort } = await props.params;
  // Most cohorts already carry their number in the title.
  const title = new RegExp(`الدفعة ${cohort}(?!\\d)`).test(training.title) ? training.title : `${training.title} — الدفعة ${cohort}`;
  return {
    title,
    description: toPlainText(training.summary ?? training.subtitle ?? title, 155) ?? title,
    alternates: { canonical: training.href },
  };
}

export default async function LiveCohortPage(props: PageProps<"/live/[slug]/[cohort]">) {
  const training = await load(props);
  if (!training) notFound();
  return training.layout === "masterclass" ? <MasterclassPage training={training} /> : <LiveTrainingDetailPage training={training} />;
}
