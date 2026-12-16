import { Sparkles } from "lucide-react";

import { AppLink } from "@/components/ui/app-link";
import { buttonClass } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";

/** Products with lectures the study agent can answer from. */
const STUDY_TYPES = new Set(["course", "diploma"]);

/** «اسأل ماستري» on a course card: opens the study agent with this course selected. Nothing for other products. */
export function AskMasteryLink({ course, productType, title }: { /** Product id or slug. */ course: string; productType: string | null | undefined; title: string }) {
  if (!STUDY_TYPES.has(productType ?? "")) return null;
  return (
    <AppLink
      href={routes.studentMasteryAi(course)}
      aria-label={`اسأل ماستري عن: ${title}`}
      className={cn(buttonClass({ variant: "soft", block: true }), "gap-2")}
    >
      <Sparkles aria-hidden="true" className="size-5 fill-none" />
      اسأل ماستري
    </AppLink>
  );
}
