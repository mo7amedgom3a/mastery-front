import type { Metadata } from "next";

import { PathDetail } from "@/features/student-learning-path/components/detail/path-detail";
import { loadOfferPlans } from "@/features/subscriptions/api/load-plans";

export const metadata: Metadata = { title: "تعديل المسار" };

export default async function Page({ params }: PageProps<"/students/learning-path/[pathId]/edit">) {
  const [{ pathId }, offerPlans] = await Promise.all([params, loadOfferPlans()]);
  return (
    <section aria-label="تعديل المسار">
      <PathDetail key={pathId} pathId={pathId} editing offerPlans={offerPlans} />
    </section>
  );
}
