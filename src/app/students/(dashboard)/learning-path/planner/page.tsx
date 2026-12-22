import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { StudentPageHeader } from "@/features/student-dashboard/components/student-page-header";
import { PlannerPage } from "@/features/student-planner/planner-page";

export const metadata: Metadata = { title: "خطة التعلّم" };

/** The learning calendar, part of «مسار التعلّم» (it moved here from /students/planner, which redirects). */
export default function Page() {
  return (
    <section aria-labelledby="student-planner-title">
      <StudentPageHeader
        id="student-planner-title"
        title="خطة التعلّم"
        lead="تقويمك للتعلّم: جلسات مسارك ومهامك وملاحظاتك، مع محاضرات دبلوماتك المباشرة واستشاراتك القادمة."
        actions={
          <ButtonLink href={routes.studentLearningPath()} variant="ghost" size="sm">
            <ArrowRight className="size-4" aria-hidden />
            مسار التعلّم
          </ButtonLink>
        }
      />
      {/* The page reads `?date=` from the URL, which needs a Suspense boundary. */}
      <Suspense fallback={<Skeleton className="h-96" />}>
        <PlannerPage />
      </Suspense>
    </section>
  );
}
