"use client";

import { useId } from "react";

import type { OnboardingOptionsResponse } from "@/lib/api/catalog";

import { ChoiceChip } from "../components/choice-chip";
import { StepFrame } from "../components/step-frame";
import { categoryNames, pruneToScope } from "../model/catalog-scope";
import { toggleId, useOnboardingStore } from "../model/onboarding-store";

const GOAL_MAX = 500;

/** The goal and the fields (catalog categories) it is about. The fields narrow every later step. */
export function GoalStep({ options }: { options: OnboardingOptionsResponse }) {
  const goal = useOnboardingStore((state) => state.goal);
  const categoryIds = useOnboardingStore((state) => state.categoryIds);
  const update = useOnboardingStore((state) => state.update);
  const goalId = useId();
  const categories = options.categories ?? [];

  const toggle = (categoryId: string) => {
    const next = toggleId(categoryIds, categoryId);
    const state = useOnboardingStore.getState();
    update({
      categoryIds: next,
      domain: categoryNames(options, next).join("، ") || null,
      // Picks from a field that is no longer chosen go too.
      ...pruneToScope(state, options, next),
    });
  };

  return (
    <StepFrame
      step="goal"
      title="ما الذي تريد تحقيقه؟"
      lead="أخبرنا بهدفك والمجالات التي تهمّك، لنقترح عليك برامج منها فقط."
      canContinue={categoryIds.length > 0 || goal.trim().length >= 3}
    >
      <div className="ma-field">
        <label htmlFor={goalId} className="font-bold">
          هدفك من التعلّم
        </label>
        <textarea
          id={goalId}
          value={goal}
          maxLength={GOAL_MAX}
          rows={3}
          onChange={(event) => update({ goal: event.target.value })}
          placeholder="مثلاً: أريد الانتقال إلى وظيفة في التسويق الرقمي خلال ستة أشهر"
          className="ma-input min-h-28 resize-y py-3 leading-7"
        />
      </div>

      <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
        {/* The live catalog's own categories (BUG-048: several can be picked). */}
        <legend className="mb-1 p-0 font-bold">المجالات التي تهمّك</legend>
        <p className="m-0 mb-2 text-sm text-fg-muted">اختر مجالاً أو أكثر، وستظهر لك مهاراته وبرامجه فقط.</p>
        <div className="flex flex-wrap gap-2">
          {categories.map((category) => (
            <ChoiceChip
              key={category.category_id}
              selected={categoryIds.includes(category.category_id)}
              onToggle={() => toggle(category.category_id)}
            >
              {category.name.trim()}
            </ChoiceChip>
          ))}
        </div>
      </fieldset>
    </StepFrame>
  );
}
