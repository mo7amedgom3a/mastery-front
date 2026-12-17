"use client";

import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { motion } from "motion/react";

import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { RecommendationGrid } from "@/features/student-dashboard/components/recommendation-grid";
import { recommendationQueries } from "@/lib/api/recommendations";

const LIMIT = 6;

/** What the agent says about the choices; with a welcome after the first onboarding. */
function AdviceMessage() {
  // The same cache entry as the grid below.
  const advice = useQuery(recommendationQueries.advice({ limit: LIMIT, wait: true }));
  if (!advice.data?.message) return null;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 220, damping: 26 }}
      className="flex items-start gap-4 rounded-panel border border-line bg-surface p-5 md:p-6"
    >
      <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-ink">
        <Sparkles className="size-5 fill-none" />
      </span>
      <div className="flex min-w-0 flex-col gap-2">
        {advice.data.welcome ? <p className="m-0 text-lg leading-8 font-bold">{advice.data.welcome}</p> : null}
        <p className="m-0 max-w-[75ch] leading-8">{advice.data.message}</p>
        <p className="m-0 text-xs text-fg-muted">كتبها مساعد ماستري الذكي بناءً على إجاباتك.</p>
      </div>
    </motion.div>
  );
}

/** After onboarding: starting points picked from the answers and explained by the agent, then on to the dashboard. */
export function OnboardingStartPage() {
  return (
    <motion.section
      aria-labelledby="onboarding-start-title"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 220, damping: 26 }}
      className="flex flex-col gap-8"
    >
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex max-w-[60ch] flex-col gap-3">
          <Sparkles aria-hidden="true" className="size-10 fill-none text-accent" />
          <h1 id="onboarding-start-title" className="m-0 text-3xl leading-[1.4] font-bold md:text-4xl">
            نقطة البداية المقترحة لك
          </h1>
          <p className="m-0 leading-7 text-fg-muted">
            اخترنا هذه البرامج بناءً على أهدافك والمهارات التي تريد اكتسابها. يمكنك تعديل إجاباتك في أي وقت من ملفك.
          </p>
        </div>
        <ButtonLink href={routes.studentHome} variant="primary">
          افتح لوحتك
        </ButtonLink>
      </header>
      <AdviceMessage />
      <RecommendationGrid limit={LIMIT} wait />
    </motion.section>
  );
}
