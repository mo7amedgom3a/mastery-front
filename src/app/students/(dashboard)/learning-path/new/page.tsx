import type { Metadata } from "next";

import { StudentPageHeader } from "@/features/student-dashboard/components/student-page-header";
import { WizardPage } from "@/features/student-learning-path/components/wizard/wizard-page";

export const metadata: Metadata = { title: "مسار جديد" };

export default function Page() {
  return (
    <section aria-labelledby="student-learning-path-new-title">
      <StudentPageHeader id="student-learning-path-new-title" title="مسار جديد" lead="أربع خطوات قصيرة، ونبني لك مسارًا يناسب هدفك ووقتك وميزانيتك." />
      <WizardPage />
    </section>
  );
}
