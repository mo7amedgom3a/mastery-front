import type { Metadata } from "next";

import { SupportCreatePage } from "@/features/support/support-create-page";

export const metadata: Metadata = {
  title: "فتح تذكرة دعم جديدة | ماستري أكاديمي",
  description: "تقديم طلب دعم فني أو مالي لفريق خدمة المستفيدين.",
};

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export default async function Page({ searchParams }: { searchParams: Promise<{ order?: string | string[] }> }) {
  const { order } = await searchParams;
  return <SupportCreatePage orderId={typeof order === "string" && UUID_RE.test(order) ? order : null} />;
}
