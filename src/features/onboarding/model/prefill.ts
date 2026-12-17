import type {
  LearningProfileResponse,
  OnboardingQuestionsResponse,
  SavedOnboardingAnswers,
} from "@/lib/api/customers";

import { useOnboardingStore, type OnboardingAnswers } from "./onboarding-store";

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

/**
 * What the customer told us, rebuilt from the saved learning profile and onboarding answers. The
 * profile holds goal, domain, level, minutes and target skills; the skills
 * already mastered travel in the skills answer's `raw_answer` (see `buildAnswers`).
 */
export function savedAnswers(
  profile: LearningProfileResponse | undefined,
  answers: SavedOnboardingAnswers | undefined,
  questions: OnboardingQuestionsResponse | undefined,
): OnboardingAnswers {
  const codeById = new Map((questions ?? []).map((question) => [question.question_id, question.code]));
  const byCode = new Map((answers ?? []).map((answer) => [codeById.get(answer.question_id), answer]));
  const skillsRaw = (byCode.get("target_skills")?.raw_answer ?? {}) as Record<string, unknown>;
  const goalRaw = (byCode.get("learning_goal")?.raw_answer ?? {}) as Record<string, unknown>;
  const domain = profile?.domain ?? null;

  return {
    goal: profile?.goal ?? byCode.get("learning_goal")?.answer_text ?? "",
    domain,
    categoryIds: strings(goalRaw.category_ids),
    targetSkillIds: (profile?.target_skills ?? []).map((item) => item.skill_id),
    currentSkillIds: strings(skillsRaw.current_skill_ids),
    level: profile?.current_level ?? byCode.get("current_level")?.answer_key ?? null,
    weeklyMinutes: profile?.weekly_study_minutes ?? null,
  };
}

/** Loads saved answers into the onboarding flow, so editing starts from what was chosen. */
export function prefillOnboarding(answers: OnboardingAnswers): void {
  const store = useOnboardingStore.getState();
  store.reset();
  store.update(answers);
}
