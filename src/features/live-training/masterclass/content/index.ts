import { trainingStar } from "./training-star";
import type { MasterclassContent } from "./types";

/**
 * Custom-coded content per diploma slug. `live-404` is the Training Star's slug until it is renamed
 * to `training-star` (the old one then redirects), so both point at the same content.
 */
const CONTENT: Record<string, MasterclassContent> = {
  "training-star": trainingStar,
  "live-404": trainingStar,
};

/** The masterclass content of a diploma, or null: the page then shows only its generic masterclass parts. */
export function masterclassContent(slug: string): MasterclassContent | null {
  return CONTENT[slug] ?? null;
}

export type { MasterclassContent } from "./types";
