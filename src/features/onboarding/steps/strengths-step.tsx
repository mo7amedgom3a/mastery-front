"use client";

import type { OnboardingOptionsResponse } from "@/lib/api/catalog";

import { SkillPicker } from "../components/skill-picker";
import { StepFrame } from "../components/step-frame";
import { toggleId, useOnboardingStore } from "../model/onboarding-store";

/** Skills the customer already has (optional); kept with the onboarding answers. */
export function StrengthsStep({ options }: { options: OnboardingOptionsResponse }) {
  const selected = useOnboardingStore((state) => state.currentSkillIds);
  const targets = useOnboardingStore((state) => state.targetSkillIds);
  const categoryIds = useOnboardingStore((state) => state.categoryIds);
  const update = useOnboardingStore((state) => state.update);

  return (
    <StepFrame
      step="strengths"
      title="ما المهارات التي تتقنها بالفعل؟"
      lead="اختياري: يساعدنا على تجنّب اقتراح ما تعرفه مسبقاً."
      canContinue
      nextLabel={selected.length > 0 ? "التالي" : "تخطَّ هذه الخطوة"}
    >
      <SkillPicker
        options={options}
        categoryIds={categoryIds}
        selected={selected}
        exclude={targets}
        onToggle={(skillId) => update({ currentSkillIds: toggleId(selected, skillId) })}
      />
    </StepFrame>
  );
}
