import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ConsultationStudio } from "@/features/expert-studio/loaders";

export const metadata: Metadata = { title: "صفحة الاستشارة" };

export default async function Page({ params }: PageProps<"/expert/studio/consultations/[productId]">) {
  const { productId } = await params;
  if (!/^[0-9a-fA-F-]{36}$/.test(productId)) notFound();
  return <ConsultationStudio productId={productId} />;
}
