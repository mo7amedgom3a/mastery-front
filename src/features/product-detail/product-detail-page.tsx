import { loadOfferPlans } from "@/features/subscriptions/api/load-plans";

import { ProductDetailView } from "./components/product-detail-view";
import type { ProductDetailData } from "./model/types";

/** Server component wrapper for the course/diploma page. */
export async function ProductDetailPage({ data }: { data: ProductDetailData }) {
  return <ProductDetailView data={data} preview={false} offerPlans={await loadOfferPlans()} />;
}
