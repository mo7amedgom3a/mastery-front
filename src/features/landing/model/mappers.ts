import type { Route } from "next";

import { PACKAGES_LISTED } from "@/config/catalog";
import { routes } from "@/config/routes";
import type { BundleLandingVM } from "@/features/bundle-detail/model/types";
import type { LiveTrainingVM } from "@/features/live-training/model/types";
import type { CatalogCard } from "@/lib/api/browse";
import type { InstructorNames } from "@/lib/api/instructor-names";
import type {
  LandingPageResponse,
  LegacyConsultationsResponse,
  LegacyDiplomasResponse,
  LegacyPackagesResponse,
} from "@/lib/api/legacy";
import type { SearchResponse } from "@/lib/api/search";
import {
  cleanText,
  formatDurationFromSeconds,
  formatMinutes,
  instructorLabel,
  toPlainText,
} from "@/lib/format";
import { resolvePriceRows, toPricing, type PriceRow } from "@/lib/pricing";
import { sanitizeFaqs } from "@/lib/seo/faq";

import { MAX_CARDS } from "./limits";
import { defaultOrder } from "./order";
import type {
  CategoryVM,
  ConsultationCardVM,
  CourseCardVM,
  FaqVM,
  FilterVM,
  LandingData,
  LandingRowName,
  LandingRowOrder,
  PackageCardVM,
  StatVM,
} from "./types";

// Landing, course and diploma lists all return the same course schema (and packages share one too).
export type CourseDto = LandingPageResponse["courses"]["items"][number];
export type PackageDto = LandingPageResponse["packages"]["items"][number];
type SearchItemDto = SearchResponse["items"][number];
/** Legacy consultations use a numeric id; B2C-created ones add their catalog slug (id 0). */
export type ConsultationDto = LandingPageResponse["consultations"]["items"][number] & {
  slug?: string;
  /** Catalog cards name their category instead of listing ids (see `cardToConsultationDto`). */
  category_name?: string | null;
};
type CategoryDto = LandingPageResponse["categories"][number];
type FaqDto = LandingPageResponse["faqs"][number];
type InsightsDto = LandingPageResponse["insights"];

export { MAX_CARDS };

export function positiveOrNull(value: number | null | undefined): number | null {
  return value && value > 0 ? value : null;
}

/** Some legacy rows are admin tests ("test") or have no usable image; keep them off the storefront. */
export function isPublishable(item: { active: boolean; name?: string | null; image?: string | null }): boolean {
  const name = cleanText(item.name);
  return item.active && !!name && name.toLowerCase() !== "test" && !!item.image;
}

/**
 * Consultations are text-first: an expert can publish one before uploading artwork, so only the
 * title matters. A real "Software Testing" consultation stays; a bare "test"/"QA" row does not.
 */
export function isPublishableConsultation(item: { active: boolean; name?: string | null }): boolean {
  const name = cleanText(item.name);
  return item.active && !!name && !/^(?:test|qa)$/i.test(name) && !/\b(?:test|qa)\b/i.test(name);
}

/**
 * Search-index facts about one product, keyed by legacy id. The index classifies every diploma and
 * package (the legacy rows mostly have no category) and knows package prices the legacy list lacks.
 */
type IndexEntry = { labels: string[]; price: number | null };
export type SearchIndex = Map<number, IndexEntry>;

/** Index slugs are `${kind}-${legacyId}`, e.g. `diploma-270`. */
export function toSearchIndex(kind: string, response: SearchResponse | null): SearchIndex {
  const index: SearchIndex = new Map();
  for (const item of response?.items ?? []) {
    const id = legacyIdFromSlug(kind, item);
    if (id === null) continue;
    const labels = item.categories.map((label) => cleanText(label)).filter((label): label is string => !!label);
    const price = item.price_amount === null || item.price_amount === undefined ? null : Number(item.price_amount);
    index.set(id, { labels, price: price !== null && Number.isFinite(price) ? price : null });
  }
  return index;
}

function legacyIdFromSlug(kind: string, item: SearchItemDto): number | null {
  const match = item.slug?.match(new RegExp(`^${kind}-(\\d+)$`));
  return match ? Number(match[1]) : null;
}

/**
 * Legacy rows carry a placeholder `price` of 0 when the real price lives in the price list, so
 * only a price-list row can say "free"; the bare column counts only when positive.
 * When the full price list is known (`rows`: the detail's `prices[]`), it decides, because the API's
 * own `current_price` drops main prices stored with a past window (see `resolvePriceRows`).
 * Returns the raw amounts: what is paid now, and the base price a running offer undercuts.
 */
export function priceAmounts(
  dto: CourseDto | PackageDto,
  rows?: readonly PriceRow[],
): { current: number | null; original: number | null } {
  const resolved = rows && rows.length > 0 ? resolvePriceRows(rows) : null;
  const current = resolved?.current?.price ?? dto.current_price?.price ?? positiveOrNull(dto.price);
  const original = resolved?.current ? resolved.original : dto.original_price;
  return { current: current ?? null, original: original ?? null };
}

export function coursePricing(dto: CourseDto, rows?: readonly PriceRow[]) {
  const { current, original } = priceAmounts(dto, rows);
  return {
    price: toPricing(current, original, null, { type: dto.is_diploma ? "diploma" : "course", slug: `${dto.is_diploma ? "diploma" : "course"}-${dto.id}` }),
    priceAmount: positiveOrNull(current),
  };
}

/** Same rule as `coursePricing`: a package's `prices[]` (from its detail) decides when present. */
export function packagePricing(dto: PackageDto, rows?: readonly PriceRow[]) {
  const { current, original } = priceAmounts(dto, rows);
  return { price: toPricing(current, original, null, { type: "package", slug: `package-${dto.id}` }), priceAmount: positiveOrNull(current) };
}

export function mapCourse(dto: CourseDto, filterKeys: string[] = [], instructors?: InstructorNames): CourseCardVM {
  const trainers = instructors?.get(`${dto.is_diploma ? "diploma" : "course"}:${dto.id}`);
  return {
    id: dto.id,
    slug: `${dto.is_diploma ? "diploma" : "course"}-${dto.id}`,
    title: cleanText(dto.name) ?? "",
    summary: toPlainText(dto.description ?? dto.intro, 140),
    image: dto.image || dto.square_image || null,
    href: dto.is_diploma ? routes.diploma(dto.id) : routes.course(dto.id),
    category: cleanText(dto.category_name),
    duration: formatDurationFromSeconds(dto.duration),
    instructor: instructorLabel(trainers?.map((trainer) => trainer.name)),
    instructorAvatar: trainers?.[0]?.avatar ?? null,
    ...coursePricing(dto),
    filterKeys,
  };
}

/** A live diploma listed with the diplomas: the same product, so the card opens its live page. */
export function mapLiveDiplomaCard(card: CatalogCard): CourseCardVM | null {
  if (card.product_type !== "live_diploma" || !isPublishable({ active: true, name: card.title, image: card.image })) return null;
  const category = cleanText(card.category);
  return {
    id: 0,
    slug: card.slug,
    title: cleanText(card.title) ?? "",
    summary: toPlainText(card.short_description, 140),
    image: card.image,
    href: routes.liveTraining(card.slug),
    category,
    duration: null,
    instructor: cleanText(card.instructor_name),
    instructorAvatar: card.instructor_avatar,
    price: toPricing(card.price?.amount, card.price?.compare_at_amount, null, { type: card.product_type, slug: card.slug }),
    priceAmount: positiveOrNull(card.price?.amount),
    filterKeys: category ? [category] : [],
    live: true,
  };
}

export function mapPackage(dto: PackageDto, entry?: IndexEntry): PackageCardVM {
  // `current_price` needs the pricing-aware backend; until then the search index has the price.
  const current = dto.current_price?.price ?? positiveOrNull(dto.price) ?? positiveOrNull(entry?.price);
  return {
    id: dto.id,
    title: cleanText(dto.name) ?? "",
    summary: toPlainText(dto.description, 140),
    image: dto.image ?? null,
    href: routes.package(dto.id),
    courseCount: dto.course_count,
    price: toPricing(current, dto.original_price, null, { type: "package", slug: `package-${dto.id}` }),
    priceAmount: positiveOrNull(current),
    filterKeys: entry?.labels ?? [],
  };
}

export function mapConsultation(dto: ConsultationDto, filterKeys: string[] = []): ConsultationCardVM {
  const slug = dto.slug ?? null;
  return {
    id: dto.id,
    slug,
    title: cleanText(dto.name) ?? "",
    summary: toPlainText(dto.body, 140),
    image: dto.image ?? null,
    href: routes.consultation(slug ?? dto.id),
    consultant: cleanText(dto.consultant_name),
    sessions: dto.number_of_sessions,
    sessionLength: formatMinutes(dto.session_duration),
    price: toPricing(dto.price),
    priceAmount: positiveOrNull(dto.price),
    filterKeys,
  };
}

function mapCategory(dto: CategoryDto): CategoryVM | null {
  const name = cleanText(dto.name);
  if (!name || dto.parent_id !== null) {
    return null;
  }
  return { id: dto.id, name, href: routes.category(dto.id) };
}

function mapFaq(dto: FaqDto): FaqVM | null {
  const question = cleanText(dto.question);
  const answer = toPlainText(dto.answer, 800);
  return question && answer ? { question, answer } : null;
}
/** Only real, non-zero counters are shown; a "0 شهادة" stat hurts more than it helps. */
function mapStats(insights: InsightsDto | null | undefined): StatVM[] {
  if (!insights) {
    return [];
  }
  const candidates: StatVM[] = [
    { key: "courses", value: insights.active_courses, label: "دورة تدريبية" },
    { key: "instructors", value: insights.active_instructors, label: "خبير ومدرّب" },
    { key: "diplomas", value: insights.active_diplomas, label: "دبلوم احترافي" },
    ...(PACKAGES_LISTED ? [{ key: "packages", value: insights.active_packages, label: "باقة تعليمية" }] : []),
    { key: "certificates", value: insights.certificates_issued, label: "شهادة صادرة" },
    { key: "graduates", value: insights.students_with_completed_courses, label: "متعلّم أتمّ دوراته" },
  ];
  return candidates.filter((stat) => stat.value > 0).slice(0, 4);
}

/**
 * Filter chips from item labels, most-used first; labels are both the key and the text. `hrefFor`
 * gives a chip its "view all" target (the search page for that category), when there is one.
 */
function labelFilters(items: { filterKeys: string[] }[], hrefFor?: (label: string) => Route | undefined): FilterVM[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    for (const key of item.filterKeys) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts]
    .toSorted(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b, "ar"))
    .map(([key]) => ({ key, label: key, href: hrefFor?.(key) }));
}

/** Search category slug of a legacy category, as `routes.category` builds it. */
const searchCategorySlug = (id: number) => `legacy-category-${id}`;

/** Index labels are top-level category names: the search page for one type inside that category. */
function categoryHrefByName(
  type: "diploma" | "package",
  categories: CategoryVM[],
): (label: string) => Route | undefined {
  const byName = new Map(categories.map((category) => [category.name, category.id]));
  return (label) => {
    const id = byName.get(label);
    return id === undefined ? undefined : routes.categoryOf(type, searchCategorySlug(id));
  };
}

export type CategoryCourses = { categoryId: number; items: CourseDto[] };

/**
 * The featured rail followed by each category's rail, one card per course: a course listed in
 * several categories carries all of their keys. Categories without courses get no chip.
 */
function mapCourseRails(
  featured: CourseDto[],
  categoryCourses: CategoryCourses[],
  categories: CategoryVM[],
  instructors: InstructorNames,
): { courses: CourseCardVM[]; filters: FilterVM[] } {
  const byId = new Map<number, CourseCardVM>();
  const add = (dto: CourseDto, key?: string) => {
    if (!isPublishable(dto)) return false;
    const course = byId.get(dto.id) ?? mapCourse(dto, [], instructors);
    if (key && !course.filterKeys.includes(key)) course.filterKeys.push(key);
    byId.set(dto.id, course);
    return true;
  };

  // A featured course also shows under its category's chip, not only under «الكل».
  const keyByName = new Map(categories.map((category) => [category.name, String(category.id)]));
  featured.forEach((dto) => add(dto, keyByName.get(cleanText(dto.category_name) ?? "")));
  const filled = new Set<number>();
  for (const { categoryId, items } of categoryCourses) {
    const key = String(categoryId);
    if (items.map((dto) => add(dto, key)).some(Boolean)) filled.add(categoryId);
  }

  return {
    courses: [...byId.values()],
    filters: categories
      .filter((category) => filled.has(category.id))
      .map((category) => ({ key: String(category.id), label: category.name, href: category.href })),
  };
}

/** Experts (catalog keys) whose consultation leads the rail, in this order: حذيفة حجازي، مظهر قنطقجي، مروة الشرع. */
const LEAD_CONSULTATION_EXPERTS = ["7", "9", "14"];

/** The first consultation of each lead expert, in their order, then everything else as the API sent it. */
function leadExpertsFirst(items: ConsultationDto[]): ConsultationDto[] {
  const leads = LEAD_CONSULTATION_EXPERTS.map((key) => items.find((dto) => dto.expert_key === key)).filter(
    (dto): dto is ConsultationDto => dto !== undefined,
  );
  return [...leads, ...items.filter((dto) => !leads.includes(dto))];
}

/**
 * Consultations under the chips of the top-level categories the API files them in (their own
 * categories plus the ones their consultant teaches in; sub-categories roll up to their parent).
 * Chips follow the category order and use the same keys as the course chips; categories without
 * consultations get none, and consultations the API can't place show under "الكل" only.
 */
function mapConsultationRail(
  items: ConsultationDto[],
  allCategories: CategoryDto[],
  categories: CategoryVM[],
  order: LandingRowOrder | undefined,
): { consultations: ConsultationCardVM[]; filters: FilterVM[] } {
  const parentOf = new Map(allCategories.map((category) => [category.id, category.parent_id]));
  const topLevel = (id: number): number => {
    let current = id;
    // Bounded: a cycle in legacy data must not hang the page.
    for (let depth = 0; depth < 5; depth++) {
      const parent = parentOf.get(current);
      if (parent === null || parent === undefined) break;
      current = parent;
    }
    return current;
  };
  // Catalog cards name their category instead of listing ids; match it to the category tree.
  const idByName = new Map<string, number>();
  for (const category of allCategories) {
    const name = cleanText(category.name);
    if (name && !idByName.has(name)) idByName.set(name, category.id);
  }
  const slugOf = (dto: ConsultationDto) => dto.slug ?? `consultation-${dto.id}`;
  const consultations = defaultOrder(items.filter(isPublishableConsultation), slugOf, order, leadExpertsFirst).map((dto) => {
    const named = idByName.get(cleanText(dto.category_name) ?? "");
    const ids = [...(dto.category_ids ?? []), ...(named === undefined ? [] : [named])];
    const keys = [...new Set(ids.map((id) => String(topLevel(id))))];
    return mapConsultation(dto, keys);
  });
  const filled = new Set(consultations.flatMap((consultation) => consultation.filterKeys));
  return {
    consultations,
    filters: categories
      .filter((category) => filled.has(String(category.id)))
      .map((category) => ({
        key: String(category.id),
        label: category.name,
        href: routes.categoryOf("consultation", searchCategorySlug(category.id)),
      })),
  };
}

export const emptyLandingData: LandingData = {
  categories: [],
  courses: [],
  courseFilters: [],
  coursesTotal: 0,
  diplomas: [],
  diplomaFilters: [],
  packages: [],
  packageFilters: [],
  bundles: [],
  bundleFilters: [],
  consultations: [],
  consultationFilters: [],
  faqs: [],
  stats: [],
  liveTrainings: [],
};

export type LandingSources = {
  landing: LandingPageResponse | null;
  categoryCourses: CategoryCourses[];
  activeDiplomas: LegacyDiplomasResponse | null;
  /** Live diplomas listed with the diplomas; they lead the rail, since their batch has a date. */
  liveDiplomas: CatalogCard[];
  packages: LegacyPackagesResponse | null;
  /** Every consultation; the landing aggregate only carries the first few. */
  consultations: LegacyConsultationsResponse | null;
  /** Catalog bundles, already mapped (see features/bundle-detail). */
  bundles: BundleLandingVM | null;
  diplomaIndex: SearchIndex;
  packageIndex: SearchIndex;
  instructors: InstructorNames;
  liveTrainings: LiveTrainingVM[];
  /** The default order of the product rows (founders first, then the most popular); empty when the API has none. */
  orders: Partial<Record<LandingRowName, LandingRowOrder>>;
};

export function mapLandingData({
  landing,
  categoryCourses,
  activeDiplomas,
  liveDiplomas,
  packages: allPackages,
  consultations: allConsultations,
  bundles,
  diplomaIndex,
  packageIndex,
  instructors,
  liveTrainings,
  orders,
}: LandingSources): LandingData {
  if (!landing && !activeDiplomas && !allPackages && !allConsultations) {
    return { ...emptyLandingData, bundles: bundles?.bundles ?? [], bundleFilters: bundles?.filters ?? [], liveTrainings };
  }

  const categories = (landing?.categories ?? [])
    .toSorted((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map(mapCategory)
    .filter((category): category is CategoryVM => category !== null);

  const courseRails = mapCourseRails(landing?.courses.items ?? [], categoryCourses, categories, instructors);

  // The aggregate endpoint returns featured diplomas regardless of status; prefer the active list.
  const diplomaSource = activeDiplomas?.items ?? landing?.diplomas.items ?? [];
  const recorded = diplomaSource.filter(isPublishable).map((dto) => {
    const category = cleanText(dto.category_name);
    return mapCourse(dto, diplomaIndex.get(dto.id)?.labels ?? (category ? [category] : []), instructors);
  });
  const live = liveDiplomas.map(mapLiveDiplomaCard).filter((card): card is CourseCardVM => card !== null);
  // After the founders': live ones lead, since their batch has a date.
  const diplomas = defaultOrder([...live, ...recorded], (card) => card.slug, orders.diplomas, (rest) => rest.toSorted((a, b) => Number(Boolean(b.live)) - Number(Boolean(a.live))));

  const packageSource = allPackages?.items ?? landing?.packages.items ?? [];
  const packages = defaultOrder(
    packageSource.filter(isPublishable).map((dto) => mapPackage(dto, packageIndex.get(dto.id))),
    (pkg) => `package-${pkg.id}`,
    orders.packages,
  );

  // The full list lets every chip fill its rail; the aggregate's few are the fallback.
  const consultationRail = mapConsultationRail(
    allConsultations?.items ?? landing?.consultations.items ?? [],
    landing?.categories ?? [],
    categories,
    orders.consultations,
  );

  return {
    categories,
    courses: defaultOrder(courseRails.courses, (course) => course.slug, orders.courses),
    courseFilters: courseRails.filters,
    coursesTotal: landing?.courses.total ?? 0,
    diplomas,
    diplomaFilters: labelFilters(diplomas, categoryHrefByName("diploma", categories)),
    packages,
    packageFilters: labelFilters(packages, categoryHrefByName("package", categories)),
    bundles: defaultOrder(bundles?.bundles ?? [], (bundle) => bundle.id, orders.bundles),
    bundleFilters: bundles?.filters ?? [],
    consultations: consultationRail.consultations,
    consultationFilters: consultationRail.filters,
    faqs: sanitizeFaqs((landing?.faqs ?? []).map(mapFaq).filter((faq): faq is FaqVM => faq !== null)),
    stats: mapStats(landing?.insights),
    liveTrainings,
  };
}
