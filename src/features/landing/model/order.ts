import type { LandingRowsResponse } from "@/lib/api/recommendations";

import type { CourseCardVM, FilterVM, LandingRowName, LandingRowOrder } from "./types";

const ROW_NAMES: readonly LandingRowName[] = ["courses", "diplomas", "consultations", "packages", "bundles"];

export function toRowOrders(response: LandingRowsResponse | null): Partial<Record<LandingRowName, LandingRowOrder>> {
  const orders: Partial<Record<LandingRowName, LandingRowOrder>> = {};
  for (const name of ROW_NAMES) {
    const row = response?.rows[name];
    if (row) orders[name] = { slugs: row.slugs, leadCount: row.lead_count, personalCount: row.personal_count };
  }
  return orders;
}

/** Items in the order of `slugs`; the ones it doesn't name keep their order after them. */
export function sortBySlugs<T>(items: readonly T[], slugOf: (item: T) => string, slugs: readonly string[]): T[] {
  const rank = new Map(slugs.map((slug, index) => [slug, index]));
  const rankOf = (item: T) => rank.get(slugOf(item)) ?? slugs.length;
  return items.toSorted((a, b) => rankOf(a) - rankOf(b));
}

/**
 * The default order of a row: the founders' products first, then `arrange`'s order for the rest (which
 * arrive most popular first). Without an order (API down), `arrange` alone decides.
 */
export function defaultOrder<T>(
  items: readonly T[],
  slugOf: (item: T) => string,
  order: LandingRowOrder | undefined,
  arrange: (rest: T[]) => T[] = (rest) => rest,
): T[] {
  if (!order) return arrange([...items]);
  const leads = new Set(order.slugs.slice(0, order.leadCount));
  const sorted = sortBySlugs(items, slugOf, order.slugs);
  return [...sorted.filter((item) => leads.has(slugOf(item))), ...arrange(sorted.filter((item) => !leads.has(slugOf(item))))];
}

/** A course's chip keys when only its category's name is known. */
function withChipKeys(course: CourseCardVM, filters: readonly FilterVM[]): CourseCardVM {
  const key = filters.find((filter) => filter.label === course.category)?.key;
  return key && !course.filterKeys.includes(key) ? { ...course, filterKeys: [...course.filterKeys, key] } : course;
}

/** The page's courses plus the visitor's own that it doesn't carry. */
export function mergeCourses(
  courses: readonly CourseCardVM[],
  extra: readonly CourseCardVM[],
  filters: readonly FilterVM[],
): CourseCardVM[] {
  const known = new Set(courses.map((course) => course.slug));
  return [...courses, ...extra.filter((course) => !known.has(course.slug)).map((course) => withChipKeys(course, filters))];
}

/**
 * A row in the visitor's order: their picks and the popular ones, without the products they own (the
 * order leaves those out). Chips of the fields their picks belong to come first.
 */
export function personalOrder<T extends { filterKeys: string[] }>(
  items: readonly T[],
  filters: readonly FilterVM[],
  slugOf: (item: T) => string,
  order: LandingRowOrder,
): { items: T[]; filters: FilterVM[] } | null {
  const named = new Set(order.slugs);
  const sorted = sortBySlugs(items.filter((item) => named.has(slugOf(item))), slugOf, order.slugs);
  const picks = new Set(order.slugs.slice(0, order.personalCount));
  const picked = sorted.filter((item) => picks.has(slugOf(item)));
  if (picked.length === 0) return null;
  const preferred = [...new Set(picked.flatMap((item) => item.filterKeys))];
  const rankOf = (filter: FilterVM) => (preferred.includes(filter.key) ? preferred.indexOf(filter.key) : preferred.length);
  return { items: sorted, filters: filters.toSorted((a, b) => rankOf(a) - rankOf(b)) };
}
