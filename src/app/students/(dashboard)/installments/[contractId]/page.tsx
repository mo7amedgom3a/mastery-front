import type { Metadata } from "next";

import { InstallmentDetailPage } from "@/features/installments/installment-detail-page";
import { StudentPageHeader } from "@/features/student-dashboard/components/student-page-header";

export const metadata: Metadata = { title: "تفاصيل الأقساط" };

export default async function Page({ params, searchParams }: PageProps<"/students/installments/[contractId]">) {
  const { contractId } = await params;
  const { card } = await searchParams;
  return (
    <section aria-labelledby="student-installment-title">
      <StudentPageHeader id="student-installment-title" title="تفاصيل الأقساط" />
      <InstallmentDetailPage contractId={contractId} cardSaved={card === "saved"} />
    </section>
  );
}
