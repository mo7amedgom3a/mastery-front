import type { ReactNode } from "react";

import { ExpertShell } from "@/features/expert-dashboard/components/expert-shell";

export default function ExpertDashboardLayout({ children }: { children: ReactNode }) {
  return <ExpertShell>{children}</ExpertShell>;
}
