import { formatMinutes } from "@/lib/format";

export const LEVEL_LABELS: Record<string, { label: string; hint: string }> = {
  beginner: { label: "مبتدئ", hint: "أبدأ من الأساسيات" },
  intermediate: { label: "متوسط", hint: "أعرف الأساسيات وأريد التعمّق" },
  advanced: { label: "متقدم", hint: "أبحث عن مستوى احترافي" },
};

export const DEFAULT_LEVELS = ["beginner", "intermediate", "advanced"];

/** Study time per week. The last one stands for anything over three hours. */
export const WEEKLY_MINUTES = [30, 60, 90, 120, 180, 240] as const;

const OVER_THREE_HOURS = 180;

/** Whether a saved weekly time is this choice (a profile from before can hold any number of minutes). */
export function isWeeklyChoice(minutes: number | null, choice: number): boolean {
  if (minutes === null) return false;
  return choice > OVER_THREE_HOURS ? minutes > OVER_THREE_HOURS : minutes === choice;
}

/** «ساعة ونصف», «ساعتان», «أكثر من 3 ساعات». */
export function weeklyTimeLabel(minutes: number): string {
  if (minutes > OVER_THREE_HOURS) return "أكثر من 3 ساعات";
  if (minutes === 60) return "ساعة";
  if (minutes === 90) return "ساعة ونصف";
  return formatMinutes(minutes) ?? "—";
}

/** Allowed values of a single-select question (`options_json` is a JSON array of strings). */
export function parseOptions(optionsJson: string | null | undefined): string[] {
  if (!optionsJson) return [];
  try {
    const parsed: unknown = JSON.parse(optionsJson);
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : [];
  } catch {
    return [];
  }
}
