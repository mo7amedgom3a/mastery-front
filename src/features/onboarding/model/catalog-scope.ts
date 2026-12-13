import type { OnboardingOptionsResponse, OnboardingSkill } from "@/lib/api/catalog";

import type { OnboardingAnswers } from "./onboarding-store";

/**
 * Onboarding choices narrowed to the categories the learner picked. The backend tags every skill,
 * topic and programme type with the categories whose published products use it, so a learner who
 * picks «التسويق المتكامل» only sees marketing skills, never "Backend" or "Python".
 * With no category picked, everything is shown.
 */

type Tagged = { category_ids?: string[] | null };

function same(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/** Whether something tagged with `category_ids` belongs to one of the chosen categories. */
export function inScope(item: Tagged, chosen: readonly string[]): boolean {
  if (chosen.length === 0) return true;
  return (item.category_ids ?? []).some((id) => chosen.some((pick) => same(pick, id)));
}

/**
 * Skills of the chosen categories. A skill's root (its group heading in the picker) is kept when
 * one of its children qualifies, so the picker can still group it; the picker lists a root with
 * children only as a heading.
 */
export function scopeSkills(skills: readonly OnboardingSkill[], chosen: readonly string[]): OnboardingSkill[] {
  if (chosen.length === 0) return [...skills];
  const matching = skills.filter((skill) => inScope(skill, chosen));
  const rootIds = new Set(matching.map((skill) => skill.parent_skill_id).filter((id): id is string => Boolean(id)));
  return skills.filter((skill) => matching.includes(skill) || rootIds.has(skill.skill_id));
}

/** Ids of the skills a learner can pick in the chosen categories (group headings excluded). */
function pickableSkillIds(skills: readonly OnboardingSkill[], chosen: readonly string[]): Set<string> {
  return new Set(skills.filter((skill) => inScope(skill, chosen)).map((skill) => skill.skill_id.toLowerCase()));
}

/** The answers with every pick outside the chosen categories dropped (after the categories change). */
export function pruneToScope(
  answers: Pick<OnboardingAnswers, "targetSkillIds" | "currentSkillIds" | "tags" | "productTypes">,
  options: OnboardingOptionsResponse,
  chosen: readonly string[],
): Pick<OnboardingAnswers, "targetSkillIds" | "currentSkillIds" | "tags" | "productTypes"> {
  const skills = pickableSkillIds(options.skills ?? [], chosen);
  const tags = new Set((options.tags ?? []).filter((tag) => inScope(tag, chosen)).map((tag) => tag.tag));
  const types = new Set(
    (options.product_types ?? []).filter((type) => inScope(type, chosen)).map((type) => type.code),
  );
  return {
    targetSkillIds: answers.targetSkillIds.filter((id) => skills.has(id.toLowerCase())),
    currentSkillIds: answers.currentSkillIds.filter((id) => skills.has(id.toLowerCase())),
    tags: answers.tags.filter((tag) => tags.has(tag)),
    productTypes: answers.productTypes.filter((code) => types.has(code)),
  };
}

/** Names of the chosen categories, for the profile's readable `domain` («التسويق، المالية»). */
export function categoryNames(options: OnboardingOptionsResponse | undefined, chosen: readonly string[]): string[] {
  const categories = options?.categories ?? [];
  return chosen
    .map((id) => categories.find((category) => same(category.category_id, id))?.name.trim())
    .filter((name): name is string => Boolean(name));
}
