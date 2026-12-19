import type { Metadata } from "next";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { StudentPageHeader } from "@/features/student-dashboard/components/student-page-header";
import { ComparePage } from "@/features/student-learning-path/components/hub/compare-page";

export const metadata: Metadata = { title: "مقارنة المسارات" };

export default function Page() {
  return (
    <section aria-labelledby="student-learning-path-compare-title">
      <StudentPageHeader id="student-learning-path-compare-title" title="مقارنة المسارات" />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <ComparePage />
      </Suspense>
    </section>
  );
}
