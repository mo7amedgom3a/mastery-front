import type { Metadata } from "next";

import { StudentPageHeader } from "@/features/student-dashboard/components/student-page-header";
import { PointsPage } from "@/features/student-study-agent/points-page";

export const metadata: Metadata = { title: "نقاط ماستري الذكي" };

export default function Page() {
  return (
    <section aria-labelledby="student-points-title">
      <StudentPageHeader id="student-points-title" title="نقاط ماستري الذكي" lead="اشترِ نقاطًا إضافية للأسئلة والملخصات والاختبارات عندما لا تكفي نقاط الشهر." />
      <PointsPage />
    </section>
  );
}
