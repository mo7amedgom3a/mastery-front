import type { LiveLabRuntime } from "../api";
import type { LabDefinition, LabSlug } from "./types";

/** Learner-facing constraint line, e.g. «مدة المكالمة: 10 دقائق». */
export function constraintLine(item: { label: { ar: string }; value?: unknown; unit?: string | null }): string {
  if (item.value === null || item.value === undefined || item.value === "") return item.label.ar;
  const value = typeof item.value === "number" ? item.value.toLocaleString("en-US") : String(item.value);
  return `${item.label.ar}: ${value}${item.unit ? ` ${item.unit}` : ""}`;
}

/**
 * A live (admin-built) lab as the shared shell, briefing and scorecard components expect it, so every
 * runtime ends on the same debrief as the hand-built labs. `extra` carries what the runtime knows
 * best: its phases, intro and engine context.
 */
export function liveLabDefinition(
  runtime: LiveLabRuntime,
  extra: { phases: string[]; intro?: string; role?: string; setting?: string; constraints?: string[] },
): LabDefinition {
  const { card, definition } = runtime;
  return {
    slug: card.slug as LabSlug,
    categoryLegacyId: card.field_category_id ?? 0,
    categoryName: card.category_name ?? "",
    title: card.title,
    tagline: card.tagline,
    role: definition.role || extra.role || "",
    scenario: definition.scenario || extra.intro || extra.setting || "",
    targets: definition.targets,
    constraints: [...new Set([...definition.constraints, ...(extra.constraints ?? [])])],
    skills: card.skills,
    difficulty: card.difficulty,
    minutes: card.minutes,
    color: card.color,
    phases: extra.phases,
    courseKeywords: definition.recommendations?.keywords ?? [],
  };
}
