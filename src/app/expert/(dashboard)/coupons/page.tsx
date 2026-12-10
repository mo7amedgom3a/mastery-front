import type { Metadata } from "next";

import { ExpertCouponsPage } from "@/features/expert-dashboard/coupons-page";
import { StudentPageHeader } from "@/features/student-dashboard/components/student-page-header";

export const metadata: Metadata = { title: "الكوبونات" };

export default function Page() {
  return (
    <section aria-labelledby="expert-coupons-title">
      <StudentPageHeader
        id="expert-coupons-title"
        title="الكوبونات"
        lead="أكواد خصم على دوراتك تشاركها مع جمهورك. يعتمد فريق ماستري كل كوبون قبل أن يعمل."
      />
      <ExpertCouponsPage />
    </section>
  );
}
