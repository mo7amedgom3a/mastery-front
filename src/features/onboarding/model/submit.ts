import {
  completeOnboarding,
  getOnboardingQuestions,
  upsertLearningProfile,
  type LearningProfileResponse,
  type OnboardingAnswersRequest,
  type OnboardingQuestionsResponse,
} from "@/lib/api/customers";

import type { OnboardingAnswers } from "./onboarding-store";

type Answer = OnboardingAnswersRequest["answers"][number];

/**
 * The answers for the backend's onboarding questions, matched by `code`. Questions that don't exist
 * are left out. The skills already mastered, which the backend has no field for, travel in the skills
 * answer's `raw_answer`.
 */
export function buildAnswers(questions: OnboardingQuestionsResponse, answers: OnboardingAnswers): Answer[] {
  const byCode = new Map(questions.filter((question) => question.is_active).map((question) => [question.code, question]));
  const result: Answer[] = [];

  const goal = byCode.get("learning_goal");
  if (goal && (answers.goal.trim() || answers.categoryIds.length > 0)) {
    result.push({
      question_id: goal.question_id,
      answer_text: answers.goal.trim() || null,
      selected_skill_ids: [],
      // The chosen categories travel here; the recommendations stay inside them, or teach a chosen skill (BUG-048).
      raw_answer: { domain: answers.domain, category_ids: answers.categoryIds },
    });
  }

  const skills = byCode.get("target_skills");
  if (skills) {
    result.push({
      question_id: skills.question_id,
      selected_skill_ids: answers.targetSkillIds,
      raw_answer: {
        current_skill_ids: answers.currentSkillIds,
        weekly_study_minutes: answers.weeklyMinutes,
      },
    });
  }

  const level = byCode.get("current_level");
  if (level && answers.level) {
    result.push({ question_id: level.question_id, answer_key: answers.level, selected_skill_ids: [], raw_answer: {} });
  }

  return result;
}

/**
 * Saves the learning profile, then the answers (which mark onboarding complete). In that order so a
 * failure part-way never leaves onboarding "complete" without the profile it describes. Returns the
 * profile as it now stands, completed.
 */
export async function submitOnboarding(answers: OnboardingAnswers): Promise<LearningProfileResponse> {
  const questions = await getOnboardingQuestions();
  const profile = await upsertLearningProfile({
    goal: answers.goal.trim() || null,
    domain: answers.domain,
    current_level: answers.level,
    weekly_study_minutes: answers.weeklyMinutes,
    // For a backend of the version before, which ignores the weekly time. Remove once production has it.
    daily_study_minutes: answers.weeklyMinutes === null ? null : Math.round(answers.weeklyMinutes / 7),
    target_skill_ids: answers.targetSkillIds,
  });
  await completeOnboarding({ answers: buildAnswers(questions, answers) });
  return { ...profile, onboarding_completed_at: profile.onboarding_completed_at ?? new Date().toISOString() };
}
