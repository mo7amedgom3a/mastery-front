import type { Metadata } from "next";

import { InstallmentsPage } from "@/features/installments/installments-page";
import { StudentPageHeader } from "@/features/student-dashboard/components/student-page-header";

export const metadata: Metadata = { title: "أقساطي" };

export default function Page() {
  return (
    <section aria-labelledby="student-installments-title">
      <StudentPageHeader id="student-installments-title" title="أقساطي" lead="ما اشتريته بالتقسيط المباشر من ماستري، ومواعيد أقساطه." />
      <InstallmentsPage />
    </section>
  );
}
