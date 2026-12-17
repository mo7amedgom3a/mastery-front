import type { Metadata } from "next";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { StudentPageHeader } from "@/features/student-dashboard/components/student-page-header";
import { LearningPathPage } from "@/features/student-learning-path/learning-path-page";
import { loadOfferPlans } from "@/features/subscriptions/api/load-plans";

export const metadata: Metadata = { title: "مساري الذكي" };

export default async function Page() {
  const offerPlans = await loadOfferPlans();
  return (
    <section aria-labelledby="student-learning-path-title">
      <StudentPageHeader
        id="student-learning-path-title"
        title="مساري الذكي"
        lead="مسار تعلّم مبني على ملفك وتقدّمك: دورات ودبلومات ومختبرات واستشارة خبير، مقسّمة على مراحل تناسب وقتك وميزانيتك."
      />
      {/* The page reads `?replan=` from the URL, which needs a Suspense boundary. */}
      <Suspense fallback={<Skeleton className="h-96" />}>
        <LearningPathPage offerPlans={offerPlans} />
      </Suspense>
    </section>
  );
}
