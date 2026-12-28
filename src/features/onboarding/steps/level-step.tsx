"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { routes } from "@/config/routes";
import { customerKeys, customerQueries } from "@/lib/api/customers";
import { recommendationKeys } from "@/lib/api/recommendations";
import { useAuthStore } from "@/lib/auth/store";
import { cn } from "@/lib/cn";

import { ChoiceChip } from "../components/choice-chip";
import { StepFrame } from "../components/step-frame";
import { DEFAULT_LEVELS, isWeeklyChoice, LEVEL_LABELS, parseOptions, WEEKLY_MINUTES, weeklyTimeLabel } from "../model/labels";
import { useOnboardingStore } from "../model/onboarding-store";
import { clearOnboardingSkip } from "../model/skip";
import { submitOnboarding } from "../model/submit";

/** Level and weekly time, then saves everything. */
export function LevelStep() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const customerId = useAuthStore((state) => state.user?.customer_id ?? null);
  const level = useOnboardingStore((state) => state.level);
  const minutes = useOnboardingStore((state) => state.weeklyMinutes);
  const update = useOnboardingStore((state) => state.update);
  // The level choices come from the backend's question when it has them.
  const questions = useQuery(customerQueries.onboardingQuestions());
  const fromQuestion = parseOptions(questions.data?.find((question) => question.code === "current_level")?.options_json);
  const levels = fromQuestion.length > 0 ? fromQuestion : DEFAULT_LEVELS;

  const save = useMutation({
    mutationFn: () => submitOnboarding(useOnboardingStore.getState()),
    onSuccess: async (profile) => {
      if (customerId) clearOnboardingSkip(customerId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: customerKeys.all }),
        queryClient.invalidateQueries({ queryKey: recommendationKeys.all }),
      ]);
      // Invalidating only marks the dashboard's copy stale, and a read right after the save can still get the
      // old row: the dashboard would see "not completed" and send the customer back to the first step.
      queryClient.setQueryData(customerKeys.learningProfile(), profile);
      router.push(routes.studentOnboardingStart);
      useOnboardingStore.getState().reset();
    },
  });

  return (
    <StepFrame
      step="level"
      title="ما مستواك الحالي؟"
      lead="وكم من الوقت تقريباً يمكنك أن تخصّص للتعلّم أسبوعياً؟"
      canContinue={Boolean(level)}
      onNext={() => save.mutate()}
      nextLabel="أنهِ وأرني اقتراحاتي"
      pending={save.isPending}
      error={save.isError ? "تعذّر حفظ إجاباتك. تحقّق من اتصالك ثم حاول مجدداً." : null}
    >
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-3 p-0 font-bold">مستواك</legend>
        <div role="radiogroup" aria-label="مستواك" className="grid gap-3 sm:grid-cols-3">
          {levels.map((value) => {
            const copy = LEVEL_LABELS[value] ?? { label: value, hint: "" };
            const checked = level === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={checked}
                onClick={() => update({ level: value })}
                className={cn(
                  "flex min-h-24 cursor-pointer flex-col items-start gap-1 rounded-panel border-2 bg-surface p-4 text-start font-[inherit] text-fg transition-colors",
                  checked ? "border-accent" : "border-line hover:border-line-strong",
                )}
              >
                <span className="text-lg font-bold">{copy.label}</span>
                {copy.hint ? <span className="text-sm leading-6 text-fg-muted">{copy.hint}</span> : null}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-3 p-0 font-bold">وقت التعلّم الأسبوعي (اختياري)</legend>
        <div className="flex flex-wrap gap-2">
          {WEEKLY_MINUTES.map((value) => {
            const selected = isWeeklyChoice(minutes, value);
            return (
              <ChoiceChip key={value} selected={selected} onToggle={() => update({ weeklyMinutes: selected ? null : value })}>
                {weeklyTimeLabel(value)}
              </ChoiceChip>
            );
          })}
        </div>
      </fieldset>
    </StepFrame>
  );
}
