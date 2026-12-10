import type { Metadata } from "next";

import { ExpertBlogListPage } from "@/features/expert-dashboard/blog/blog-list-page";
import { StudentPageHeader } from "@/features/student-dashboard/components/student-page-header";

export const metadata: Metadata = { title: "المدونة" };

export default function Page() {
  return (
    <section aria-labelledby="expert-blog-title">
      <StudentPageHeader id="expert-blog-title" title="المدونة" lead="مقالاتك على مدونة ماستري." />
      <ExpertBlogListPage />
    </section>
  );
}
