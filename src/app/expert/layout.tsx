import type { Metadata } from "next";
import type { ReactNode } from "react";

import { QueryProvider } from "@/components/providers/query-provider";

export const metadata: Metadata = {
  title: { template: "%s | لوحة الخبير", default: "لوحة الخبير" },
  robots: { index: false, follow: false },
};

/**
 * The expert area: the dashboard (`(dashboard)`, behind `ExpertShell`) and the expert sign-in pages.
 * `middleware.ts` sends guests to `/expert/login`.
 */
export default function ExpertLayout({ children }: { children: ReactNode }) {
  return <QueryProvider>{children}</QueryProvider>;
}
