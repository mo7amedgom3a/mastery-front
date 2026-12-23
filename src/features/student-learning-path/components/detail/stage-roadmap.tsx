import { Check } from "lucide-react";

import { ScrollArrows } from "@/components/ui/scroll-arrows";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

import type { Stage } from "../../model/path";

/** «المرحلة ١ → ٢ → ٣»: where the student is, one tap from each stage. */
export function StageRoadmap({ stages }: { stages: readonly Stage[] }) {
  if (stages.length < 2) return null;
  return (
    <ScrollArrows className="-mx-1">
    <nav aria-label="مراحل المسار" className="overflow-x-auto px-1 py-1">
      <ol className="m-0 flex min-w-max list-none items-center gap-0 p-0">
        {stages.map((stage, index) => (
          <li key={stage.phase} className="flex items-center">
            {index > 0 ? <span aria-hidden="true" className={cn("h-0.5 w-6 sm:w-10", stage.status === "upcoming" ? "bg-line" : "bg-accent")} /> : null}
            <a
              href={`#lp-stage-${stage.phase}`}
              aria-current={stage.status === "current" ? "step" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm whitespace-nowrap no-underline transition-colors",
                stage.status === "current" && "border-accent bg-accent text-on-accent",
                stage.status === "done" && "border-accent/60 text-fg",
                stage.status === "upcoming" && "border-line text-fg-muted hover:border-accent",
              )}
            >
              {stage.status === "done" ? <Check aria-hidden="true" className="size-3.5" /> : null}
              المرحلة {formatNumber(stage.phase)}
              {stage.status === "current" ? <span className="sr-only">(أنت هنا)</span> : null}
            </a>
          </li>
        ))}
      </ol>
    </nav>
    </ScrollArrows>
  );
}
