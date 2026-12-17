import type { OnboardingOptionsResponse, OnboardingSkill } from "@/lib/api/catalog";

type Category = NonNullable<OnboardingOptionsResponse["categories"]>[number];

export type SkillGroup = { category: Category; chosen: boolean; skills: OnboardingSkill[] };

function same(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/**
 * Skills under the catalog category that teaches them: the chosen categories first, in the order they were picked, then
 * the others. A skill of several categories is listed once, in the first of them. Skills without a category are only
 * headings of the skill tree, not choices.
 */
export function groupSkills(
  skills: readonly OnboardingSkill[],
  categories: readonly Category[],
  chosenIds: readonly string[],
  exclude: readonly string[] = [],
): SkillGroup[] {
  const isChosen = (category: Category) => chosenIds.some((id) => same(id, category.category_id));
  const listed = new Set(exclude.map((id) => id.toLowerCase()));
  const picked = chosenIds.flatMap((id) => categories.find((category) => same(category.category_id, id)) ?? []);
  return [...picked, ...categories.filter((category) => !isChosen(category))]
    .map((category) => {
      const own = skills.filter(
        (skill) =>
          !listed.has(skill.skill_id.toLowerCase()) &&
          (skill.category_ids ?? []).some((id) => same(id, category.category_id)),
      );
      own.forEach((skill) => listed.add(skill.skill_id.toLowerCase()));
      return { category, chosen: isChosen(category), skills: own };
    })
    .filter((group) => group.skills.length > 0);
}

/** Names of the chosen categories, for the profile's readable `domain` («التسويق، المالية»). */
export function categoryNames(options: OnboardingOptionsResponse | undefined, chosen: readonly string[]): string[] {
  const categories = options?.categories ?? [];
  return chosen
    .map((id) => categories.find((category) => same(category.category_id, id))?.name.trim())
    .filter((name): name is string => Boolean(name));
}
