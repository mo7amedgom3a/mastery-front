import type { Metadata } from "next";

import { ExpertChangesPage } from "@/features/expert-dashboard/changes-page";
import { StudentPageHeader } from "@/features/student-dashboard/components/student-page-header";

export const metadata: Metadata = { title: "طلباتي" };

export default function Page() {
  return (
    <section aria-labelledby="expert-changes-title">
      <StudentPageHeader id="expert-changes-title" title="طلباتي" lead="مسوداتك وما ينتظر منها مراجعة فريق ماستري." />
      <ExpertChangesPage />
    </section>
  );
}
