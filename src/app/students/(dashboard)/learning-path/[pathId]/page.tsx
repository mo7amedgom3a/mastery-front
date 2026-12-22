import type { Metadata } from "next";

import { PathDetail } from "@/features/student-learning-path/components/detail/path-detail";
import { loadOfferPlans } from "@/features/subscriptions/api/load-plans";

export const metadata: Metadata = { title: "مسار التعلّم" };

export default async function Page({ params }: PageProps<"/students/learning-path/[pathId]">) {
  const [{ pathId }, offerPlans] = await Promise.all([params, loadOfferPlans()]);
  return (
    <section aria-label="مسار التعلّم">
      <PathDetail key={pathId} pathId={pathId} editing={false} offerPlans={offerPlans} />
    </section>
  );
}
