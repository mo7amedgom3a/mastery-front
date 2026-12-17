"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

import type { OnboardingOptionsResponse, OnboardingSkill } from "@/lib/api/catalog";
import { formatCount } from "@/lib/format";

import { groupSkills, type SkillGroup } from "../model/catalog-scope";
import { ChoiceChip } from "./choice-chip";

export const SKILL_FORMS = { one: "مهارة واحدة", two: "مهارتان", few: "مهارات", many: "مهارة" };

type SkillPickerProps = {
  options: OnboardingOptionsResponse;
  /** The categories picked as the goal: listed first and open. */
  categoryIds: readonly string[];
  selected: readonly string[];
  onToggle: (skillId: string) => void;
  /** Skills chosen in another step, left out here. */
  exclude?: readonly string[];
};

type ChipsProps = { skills: readonly OnboardingSkill[] } & Pick<SkillPickerProps, "selected" | "onToggle">;

function SkillChips({ skills, selected, onToggle }: ChipsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {skills.map((skill) => (
        <ChoiceChip key={skill.skill_id} selected={selected.includes(skill.skill_id)} onToggle={() => onToggle(skill.skill_id)}>
          {skill.name}
        </ChoiceChip>
      ))}
    </div>
  );
}

/** A field the learner did not pick: closed, with the number of its skills, unless one of them is already chosen. */
function OtherField({ group, selected, onToggle }: { group: SkillGroup } & Pick<SkillPickerProps, "selected" | "onToggle">) {
  const picked = group.skills.filter((skill) => selected.includes(skill.skill_id)).length;
  const [open] = useState(picked > 0);
  return (
    <details open={open} className="group rounded-panel border border-line bg-surface">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="font-bold">{group.category.name.trim()}</span>
        <span className="text-sm whitespace-nowrap text-fg-muted">{formatCount(group.skills.length, SKILL_FORMS)}</span>
        {picked > 0 ? <span className="ma-tag ma-tag--yellow whitespace-nowrap">{`اخترت ${picked}`}</span> : null}
        <ChevronDown aria-hidden="true" className="ms-auto size-5 shrink-0 fill-none transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="px-4 pb-4">
        <SkillChips skills={group.skills} selected={selected} onToggle={onToggle} />
      </div>
    </details>
  );
}

/** Every skill the catalog teaches, by field: the learner's fields open, the others one tap away. */
export function SkillPicker({ options, categoryIds, selected, onToggle, exclude }: SkillPickerProps) {
  const groups = groupSkills(options.skills ?? [], options.categories ?? [], categoryIds, exclude);
  const chosen = groups.filter((group) => group.chosen);
  const others = groups.filter((group) => !group.chosen);

  return (
    <div className="flex flex-col gap-8">
      {chosen.map(({ category, skills }) => (
        <fieldset key={category.category_id} className="m-0 border-0 p-0">
          <legend className="mb-3 p-0 font-bold">{category.name.trim()}</legend>
          <SkillChips skills={skills} selected={selected} onToggle={onToggle} />
        </fieldset>
      ))}
      {others.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="m-0 text-base font-bold">{chosen.length > 0 ? "مهارات من مجالات أخرى" : "المهارات حسب المجال"}</h2>
          {others.map((group) => (
            <OtherField key={group.category.category_id} group={group} selected={selected} onToggle={onToggle} />
          ))}
        </section>
      ) : null}
    </div>
  );
}
