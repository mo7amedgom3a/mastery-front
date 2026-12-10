import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ProductStatsPage } from "@/features/expert-dashboard/product-stats-page";

export const metadata: Metadata = { title: "إحصاءات المنتج" };

export default async function Page({ params }: PageProps<"/expert/products/[productId]">) {
  const { productId } = await params;
  if (!/^[0-9a-fA-F-]{36}$/.test(productId)) notFound();
  return <ProductStatsPage productId={productId} />;
}
