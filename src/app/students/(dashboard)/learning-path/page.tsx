import type { Metadata } from "next";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { StudentPageHeader } from "@/features/student-dashboard/components/student-page-header";
import { LearningPathHub } from "@/features/student-learning-path/components/hub/hub-page";

export const metadata: Metadata = { title: "مسار التعلّم" };

export default function Page() {
  return (
    <section aria-labelledby="student-learning-path-title">
      <StudentPageHeader
        id="student-learning-path-title"
        title="مسار التعلّم"
        lead="مسار تعلّم مبني على ملفك وتقدّمك: دورات ودبلومات ومختبرات واستشارة خبير، مقسّمة على مراحل تناسب وقتك وميزانيتك."
      />
      {/* The hub reads `?replan=` and `?plan_subscribed=` from the URL, which needs a Suspense boundary. */}
      <Suspense fallback={<Skeleton className="h-96" />}>
        <LearningPathHub />
      </Suspense>
    </section>
  );
}
