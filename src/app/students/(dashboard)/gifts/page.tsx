import type { Metadata } from "next";

import { MyGiftsPage } from "@/features/gifts/my-gifts-page";
import { StudentPageHeader } from "@/features/student-dashboard/components/student-page-header";

export const metadata: Metadata = { title: "هداياي" };

export default function Page() {
  return (
    <section aria-labelledby="student-gifts-title">
      <StudentPageHeader id="student-gifts-title" title="هداياي" />
      <MyGiftsPage />
    </section>
  );
}
