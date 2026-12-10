import type { Metadata } from "next";

import { ExpertProductsPage } from "@/features/expert-dashboard/products-page";
import { StudentPageHeader } from "@/features/student-dashboard/components/student-page-header";

export const metadata: Metadata = { title: "منتجاتي" };

export default function Page() {
  return (
    <section aria-labelledby="expert-products-title">
      <StudentPageHeader id="expert-products-title" title="منتجاتي" lead="الدورات والدبلومات والباقات والاستشارات التي تقدّمها، مع أعداد المتعلمين والطلبات والتقييمات." />
      <ExpertProductsPage />
    </section>
  );
}
