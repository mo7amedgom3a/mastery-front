import type { ReactNode } from "react";

import { ExpertCopilotHost } from "@/features/expert-dashboard/copilot/copilot-launcher";
import { ExpertGate } from "@/features/expert-dashboard/components/expert-gate";

import "@/features/expert-studio/studio.css";

/** The expert studios: full width, no dashboard sidebar; each studio draws its own header with a back link. */
export default function ExpertStudioLayout({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="min-h-dvh">
      <ExpertGate>
        {children}
        <ExpertCopilotHost />
      </ExpertGate>
    </main>
  );
}
