import type { Metadata } from "next";

import { ConsultationPagesList } from "@/features/expert-studio/consultation-pages-list";

export const metadata: Metadata = { title: "صفحات الاستشارات" };

export default function Page() {
  return <ConsultationPagesList />;
}
