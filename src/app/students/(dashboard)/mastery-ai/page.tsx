import type { Metadata } from "next";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { StudyPage } from "@/features/student-study-agent/study-page";

export const metadata: Metadata = { title: "ماستري الذكي" };

export default function Page() {
  return (
    // As tall as the space under the topbar (the shell pads its main area by 1.5rem, 2rem from lg), so the
    // chat scrolls inside its own box and the message field stays in view.
    <section
      aria-labelledby="student-mastery-ai-title"
      className="flex h-[calc(100dvh-var(--header-h)-3rem)] min-h-[30rem] flex-col gap-3 lg:h-[calc(100dvh-var(--header-h)-4rem)]"
    >
      <h1 id="student-mastery-ai-title" className="m-0 text-xl leading-[1.4] font-bold md:text-2xl">
        ماستري الذكي
      </h1>
      {/* The page reads `?chat=` and `?course=` from the URL, which needs a Suspense boundary. */}
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <StudyPage />
      </Suspense>
    </section>
  );
}
