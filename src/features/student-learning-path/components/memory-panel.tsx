"use client";

import { useQuery } from "@tanstack/react-query";
import { Brain, ChevronLeft } from "lucide-react";
import type { Route } from "next";

import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { learningPathQueries } from "@/lib/api/learning-paths";
import { formatNumber } from "@/lib/format";

/**
 * What the planner remembers about the student is the memory every Mastery assistant shares, so it is
 * reviewed in one place: «ما فهمناه عنك» on the insights page (confirm, correct, delete, pause).
 */
export function MemoryPanel() {
  const memory = useQuery(learningPathQueries.memory());
  const count = memory.data?.items.length ?? 0;

  return (
    <AppLink
      href={`${routes.studentInsights}#memory` as Route}
      className="flex min-h-14 items-center gap-3 rounded-panel border border-line p-4 text-fg no-underline hover:border-fg"
    >
      <Brain aria-hidden="true" className="size-5 shrink-0 text-accent" />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold">
          ما فهمناه عنك
          {count > 0 ? <span className="ms-1 text-sm font-normal text-fg-muted">({formatNumber(count)})</span> : null}
        </span>
        <span className="block text-sm leading-6 text-fg-muted">
          يستخدمه المخطِّط ليبني خططك دون أن يسألك من جديد. راجعه أو صحّحه أو احذفه من صفحة رؤاك.
        </span>
      </span>
      <ChevronLeft aria-hidden="true" className="size-4 shrink-0 text-fg-muted rtl:rotate-0 ltr:rotate-180" />
    </AppLink>
  );
}
