/** Kit brand colours usable as solid fields (posters, tags, card media). Ink text on all of them. */
export type BrandColor = "coral" | "yellow" | "purple" | "sky" | "pink" | "teal" | "lilac" | "green" | "cream";

// Static class strings so Tailwind can see them.
export const brandBg: Record<BrandColor, string> = {
  coral: "bg-coral",
  yellow: "bg-yellow",
  purple: "bg-purple",
  sky: "bg-sky",
  pink: "bg-pink",
  teal: "bg-teal",
  lilac: "bg-lilac",
  green: "bg-green",
  cream: "bg-cream",
};

/** Colours the labs admin offers (and its default, `blue`) that the kit does not have. */
const COLOR_ALIASES: Record<string, BrandColor> = { blue: "sky", amber: "yellow", slate: "lilac" };

/** Background for a colour that comes from data. Always a real one: these panels carry ink text, which
    cannot be read in dark mode without it. */
export function solidBg(color: string | null | undefined): string {
  return brandBg[color as BrandColor] ?? brandBg[COLOR_ALIASES[color ?? ""] ?? "sky"];
}

/** Field rotation that keeps neighbouring blocks visually distinct. */
export const brandCycle: readonly BrandColor[] = ["coral", "yellow", "sky", "green", "lilac", "teal", "purple", "pink"];

export function brandColorAt(index: number): BrandColor {
  return brandCycle[index % brandCycle.length];
}

/** Fixed colour per training field, so a colour always means the same field wherever it appears
    (lab cards, BUG-031). Unknown fields get a stable colour from their name. */
const FIELD_COLORS: Record<string, BrandColor> = {
  "الادارة والأعمال": "yellow",
  "الإدارة والأعمال": "yellow",
  "التسويق المتكامل": "pink",
  "الحوكمة": "purple",
  "الصحة والسلامة المهنية": "green",
  "المالية والمحاسبة": "teal",
  "المبيعات وخدمة العملاء": "coral",
  "الموارد البشرية والتدريب": "lilac",
};

export function fieldColor(field: string): BrandColor {
  const known = FIELD_COLORS[field.trim()];
  if (known) return known;
  let hash = 0;
  for (const char of field) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return brandCycle[Math.abs(hash) % brandCycle.length];
}
