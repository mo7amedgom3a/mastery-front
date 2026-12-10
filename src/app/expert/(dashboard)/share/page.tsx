import type { Metadata } from "next";

import { ExpertSharePage } from "@/features/expert-dashboard/share-page";
import { StudentPageHeader } from "@/features/student-dashboard/components/student-page-header";

export const metadata: Metadata = { title: "روابط المشاركة" };

export default function Page() {
  return (
    <section aria-labelledby="expert-share-title">
      <StudentPageHeader
        id="expert-share-title"
        title="روابط المشاركة"
        lead="روابط مُتتبَّعة لكل منصة وصور جاهزة للنشر لصفحتك ودوراتك ومقالاتك، مع عدد الزيارات والطلبات التي جلبتها."
      />
      <ExpertSharePage />
    </section>
  );
}
