import { PACKAGES_LISTED } from "@/config/catalog";
import { routes } from "@/config/routes";
import { consultationCard } from "@/features/consultation-detail/model/mappers";
import { isPublishable, isPublishableConsultation, type CourseDto, type PackageDto } from "@/features/landing/model/mappers";
import { courseCard, packageCard, productHref } from "@/features/product-detail/model/mappers";
import type { RailCardVM } from "@/features/product-detail/model/types";
import type { InstructorNames } from "@/lib/api/instructor-names";
import type { SearchOptionsResponse, SearchResponse } from "@/lib/api/search";
import { cleanText } from "@/lib/format";
import { toPricing } from "@/lib/pricing";

import { skillName, tagName, typeLabel } from "../content/copy";
import {
  COHORT_TYPE,
  PAGE_SIZE,
  PRODUCT_TYPES,
  emptySearchState,
  isIndexableState,
  isLinkableState,
  searchHref,
  toggled,
  withFilters,
  type ProductType,
  type SearchState,
} from "./params";

/** The scoped trainer facet; older APIs don't send it. */
type TrainerCountDto = { code: string; count: number };
import type {
  ActiveFilterVM,
  CardTagVM,
  FacetGroupVM,
  FacetOptionVM,
  ResultCardVM,
  SearchCatalog,
  SearchCorrectionVM,
  SearchResultsVM,
  TrainerOptionVM,
  TypeTabVM,
} from "./types";

type SearchItemDto = SearchResponse["items"][number];
type OptionDto = SearchOptionsResponse["categories"][number];

/** Chips shown before "show more" in the long groups. */
const VISIBLE_CHIPS = 8;
const CARD_TAGS = 3;
const SUGGESTED_CATEGORIES = 6;

export const emptyCatalog: SearchCatalog = {
  known: { categories: new Set(), skills: new Set(), tags: new Set(), trainers: new Set(), cohorts: new Set() },
  categoryNames: new Map(),
  skillNames: new Map(),
  tagNames: new Map(),
  tagCounts: new Map(),
  categoryCounts: {},
  productCount: 0,
  trainers: [],
  topCategories: [],
};

export function mapCatalog(options: SearchOptionsResponse): SearchCatalog {
  const names = (items: OptionDto[], name: (item: OptionDto) => string) =>
    new Map(items.map((item) => [item.code.toLowerCase(), name(item)]));
  const ownNames = names(options.categories, (item) => cleanText(item.name) ?? item.code);
  // A sub-category reads "المجال › التصنيف", so the one المجال row shows the hierarchy.
  const categoryNames = names(options.categories, (item) => {
    const own = ownNames.get(item.code.toLowerCase()) ?? item.code;
    const parent = item.parent ? ownNames.get(item.parent.toLowerCase()) : null;
    return parent ? `${parent} › ${own}` : own;
  });
  const trainers = options.instructors
    .filter((trainer) => trainer.product_count > 0)
    .flatMap((trainer) => {
      const name = cleanText(trainer.display_name);
      return name ? [{ id: trainer.legacy_trainer_id, name, count: trainer.product_count }] : [];
    });

  return {
    known: {
      categories: new Set(categoryNames.keys()),
      skills: new Set(options.skills.map((item) => item.code.toLowerCase())),
      tags: new Set(options.tags.map((item) => item.code.toLowerCase())),
      trainers: new Set(trainers.map((trainer) => trainer.id)),
      cohorts: new Set((options.cohorts ?? []).map((item) => Number(item.code))),
    },
    categoryNames,
    skillNames: names(options.skills, (item) => skillName(item.code, item.name)),
    tagNames: names(options.tags, (item) => tagName(item.code, item.name)),
    tagCounts: new Map(options.tags.map((item) => [item.code.toLowerCase(), item.count])),
    categoryCounts: Object.fromEntries(options.categories.map((item) => [item.code.toLowerCase(), item.count])),
    productCount: options.product_types.reduce((total, item) => total + item.count, 0),
    trainers,
    topCategories: options.categories
      .filter((item) => item.count > 0)
      .toSorted((a, b) => b.count - a.count)
      .slice(0, SUGGESTED_CATEGORIES)
      .map((item) => ({ code: item.code.toLowerCase(), label: categoryNames.get(item.code.toLowerCase()) ?? item.code })),
  };
}

/** Selected options first, then the ones that list the most. */
function byUse(a: FacetOptionVM, b: FacetOptionVM): number {
  return Number(b.selected) - Number(a.selected) || b.count - a.count || a.label.localeCompare(b.label, "ar");
}

/** An option that would list nothing is noise, unless it is on (so it can be switched off). */
function usable(option: FacetOptionVM): boolean {
  return option.selected || option.count > 0;
}

/**
 * The result-type tabs. Counts come from the facet request (each type counted with every other
 * filter applied); it ignores the query text, so they are only passed in when there is none.
 */
export function mapTabs(state: SearchState, counts: SearchOptionsResponse | null): TypeTabVM[] {
  const found = counts ? new Map(counts.product_types.map((item) => [item.code.toLowerCase(), item.count])) : null;
  return PRODUCT_TYPES.map((type) => ({
    type,
    label: typeLabel[type].plural,
    href: searchHref(withFilters(state, { type })),
    active: state.type === type,
    count: found ? (found.get(type) ?? 0) : null,
  }));
}

/**
 * Trainers with their products under the current filters, so each count is what ticking the
 * trainer lists. Ticked trainers stay (to be unticked) even at zero. An API without the scoped
 * facet, or a failed facet request, falls back to the catalog-wide list.
 */
export function mapTrainers(
  state: SearchState,
  catalog: SearchCatalog,
  options: SearchOptionsResponse | null,
): TrainerOptionVM[] {
  const scoped = (options as { trainers?: TrainerCountDto[] } | null)?.trainers;
  if (!scoped) return catalog.trainers;
  const counts = new Map(scoped.map((item) => [Number(item.code), item.count]));
  return catalog.trainers
    .map((trainer) => ({ ...trainer, count: counts.get(trainer.id) ?? 0 }))
    .filter((trainer) => trainer.count > 0 || state.trainers.includes(trainer.id))
    .toSorted(
      (a, b) =>
        Number(state.trainers.includes(b.id)) - Number(state.trainers.includes(a.id)) ||
        b.count - a.count ||
        a.name.localeCompare(b.name, "ar"),
    );
}

/**
 * The chip rows. Counts come from the facet request for the current filters, where each group
 * is counted without its own selection; with no such response every known option is offered.
 */
export function mapFacets(
  state: SearchState,
  catalog: SearchCatalog,
  options: SearchOptionsResponse | null,
): FacetGroupVM[] {
  const counts = (items: OptionDto[] | undefined) =>
    items ? new Map(items.map((item) => [item.code.toLowerCase(), item.count])) : null;

  const link = (patch: Partial<SearchState>) => {
    const target = withFilters(state, patch);
    return { href: searchHref(target), indexable: isIndexableState(target), linkable: isLinkableState(target) };
  };

  const group = (
    names: ReadonlyMap<string, string>,
    selected: readonly string[],
    found: Map<string, number> | null,
    patch: (values: string[]) => Partial<SearchState>,
  ): FacetOptionVM[] =>
    [...names]
      .map(([code, label]) => ({
        code,
        label,
        count: found ? (found.get(code) ?? 0) : 1,
        selected: selected.includes(code),
        ...link(patch(toggled(selected, code))),
      }))
      .filter(usable)
      .toSorted(byUse);

  const categories = group(catalog.categoryNames, state.categories, counts(options?.categories), (values) => ({
    categories: values,
  }));
  const skills = group(catalog.skillNames, state.skills, counts(options?.skills), (values) => ({ skills: values }));
  const tags = group(catalog.tagNames, state.tags, counts(options?.tags), (values) => ({ tags: values }));

  // Newest cohort first, like the cohorts themselves; only diplomas have them.
  const cohortNames = new Map([...catalog.known.cohorts].map((number) => [String(number), cohortLabel(number)]));
  const cohorts =
    state.type === COHORT_TYPE
      ? group(cohortNames, state.cohorts.map(String), options ? counts(options.cohorts ?? []) : null, (values) => ({
          cohorts: values.map(Number),
        })).toSorted((a, b) => Number(b.selected) - Number(a.selected) || Number(b.code) - Number(a.code))
      : [];

  // Selected chips sort first, so "show more" never hides one that is on.
  const split = (key: FacetGroupVM["key"], label: string, all: FacetOptionVM[]): FacetGroupVM => {
    const visible = Math.max(VISIBLE_CHIPS, all.filter((option) => option.selected).length);
    return { key, label, options: all.slice(0, visible), more: all.slice(visible) };
  };

  return [
    { key: "category" as const, label: "المجال", options: categories, more: [] },
    split("cohort", "الدفعة", cohorts),
    split("skill", "المهارة", skills),
    split("tag", "الوسم", tags),
  ].filter((facet) => facet.options.length > 0);
}

const cohortLabel = (number: number) => `الدفعة ${number}`;

/** One removable chip per filter in force (the query text is edited in the search box instead). */
export function mapActiveFilters(state: SearchState, catalog: SearchCatalog): ActiveFilterVM[] {
  const without = (patch: Partial<SearchState>) => searchHref(withFilters(state, patch));
  const trainerNames = new Map(catalog.trainers.map((trainer) => [trainer.id, trainer.name]));
  const filters: ActiveFilterVM[] = [];

  for (const code of state.categories) {
    filters.push({
      key: `category:${code}`,
      label: catalog.categoryNames.get(code) ?? code,
      href: without({ categories: state.categories.filter((item) => item !== code) }),
    });
  }
  for (const code of state.skills) {
    filters.push({
      key: `skill:${code}`,
      label: catalog.skillNames.get(code) ?? skillName(code),
      href: without({ skills: state.skills.filter((item) => item !== code) }),
    });
  }
  for (const code of state.tags) {
    filters.push({
      key: `tag:${code}`,
      label: catalog.tagNames.get(code) ?? tagName(code),
      href: without({ tags: state.tags.filter((item) => item !== code) }),
    });
  }
  for (const id of state.trainers) {
    filters.push({
      key: `trainer:${id}`,
      label: trainerNames.get(id) ?? `مدرّب ${id}`,
      href: without({ trainers: state.trainers.filter((item) => item !== id) }),
    });
  }
  for (const number of state.cohorts) {
    filters.push({
      key: `cohort:${number}`,
      label: cohortLabel(number),
      href: without({ cohorts: state.cohorts.filter((item) => item !== number) }),
    });
  }
  if (state.expert) {
    filters.push({ key: "expert", label: "مدرّبون خبراء فقط", href: without({ expert: false }) });
  }
  if (state.free) {
    filters.push({ key: "free", label: "مجاني فقط", href: without({ free: false }) });
  }
  if (state.priceMin !== null || state.priceMax !== null) {
    filters.push({
      key: "price",
      label: rangeLabel("السعر", state.priceMin, state.priceMax, "$"),
      href: without({ priceMin: null, priceMax: null }),
    });
  }
  if (state.hoursMin !== null || state.hoursMax !== null) {
    filters.push({
      key: "hours",
      label: rangeLabel("المدة", state.hoursMin, state.hoursMax, " س"),
      href: without({ hoursMin: null, hoursMax: null }),
    });
  }
  return filters;
}

function rangeLabel(name: string, min: number | null, max: number | null, unit: string): string {
  const value = (amount: number) => (unit === "$" ? `$${amount}` : `${amount}${unit}`);
  if (min !== null && max !== null) return `${name}: ${value(min)} – ${value(max)}`;
  return min !== null ? `${name}: من ${value(min)}` : `${name}: حتى ${value(max ?? 0)}`;
}

/**
 * A card's topic chips: the most specific tags first. A tag that more than half the catalog
 * carries says nothing about one product, so it is left off the card (it is still a filter).
 */
function cardTags(item: SearchItemDto, catalog: SearchCatalog, type: ProductType): CardTagVM[] {
  const codes = [...new Set(item.tags.map((tag) => tag.toLowerCase()))].filter(
    (code) => catalog.known.tags.has(code) && (catalog.tagCounts.get(code) ?? 0) * 2 <= catalog.productCount,
  );
  return codes
    .toSorted((a, b) => (catalog.tagCounts.get(a) ?? 0) - (catalog.tagCounts.get(b) ?? 0))
    .slice(0, CARD_TAGS)
    .map((code) => ({
      label: catalog.tagNames.get(code) ?? tagName(code),
      // The tag opens on the card's own tab: a consultation's topic lists consultations.
      href: searchHref({ ...emptySearchState, type, tags: [code] }),
    }));
}

/**
 * A result as a card, built from the legacy record the API attaches to it, by the same mappers the
 * rails use, so a product looks and links the same everywhere. Results without a record, or whose
 * record isn't publishable (inactive, no artwork), are skipped like everywhere else.
 */
function resultCard(item: SearchItemDto, catalog: SearchCatalog): ResultCardVM | null {
  let card: RailCardVM | null = null;
  // The B2C type wins over the legacy record: staff may have turned an LMS course into a live diploma.
  if (item.product_type === "live_diploma") {
    card = b2cCard(item);
  } else if (item.course && isPublishable(item.course)) {
    const kind: ProductType =
      item.product_type === "diploma" || item.product_type === "course"
        ? (item.product_type as ProductType)
        : item.course.is_diploma
          ? "diploma"
          : "course";
    const names = item.instructors.map((name) => cleanText(name)).filter((name): name is string => !!name);
    // The index has names only: these cards show the plain instructor icon, no photo.
    const trainers = [...new Set(names)].map((name) => ({ name, avatar: null }));
    const instructors: InstructorNames = new Map([[`${kind}:${item.course.id}`, trainers]]);
    card = courseCard(withCatalogPrice({ ...item.course, is_diploma: kind === "diploma" }, item), instructors);
  } else if (item.package && isPublishable(item.package)) {
    card = PACKAGES_LISTED ? packageCard(withCatalogPrice(item.package, item)) : null;
  } else if (item.consultation && isPublishableConsultation(item.consultation)) {
    card = consultationCard(item.consultation);
  } else {
    card = b2cCard(item);
  }
  const kind = card?.kind === "live_diploma" ? "diploma" : card?.kind;
  const type = PRODUCT_TYPES.find((value): value is ProductType => value === kind) ?? emptySearchState.type;
  if (!card) return null;
  // The recording of a cohort, when the search is about cohorts: say which one it is.
  const recorded = card.kind !== "live_diploma" && item.cohort_number ? { tag: `تسجيل ${cohortLabel(item.cohort_number)}` } : null;
  return { ...card, ...recorded, tags: cardTags(item, catalog, type) };
}

/**
 * The price on the result itself is the catalog price: the one the product page, the cart and
 * checkout use. The legacy record has its own price list, which lacks a row for a course priced in
 * the admin, and its card then showed no price and no cart button. So a catalog price the record
 * doesn't agree with replaces the record's. While the two agree the record is kept as it is, so a
 * running legacy offer still shows the base price it undercuts.
 * A zero is left to the record: free enrolment is decided by a real price row (see `toPricing`).
 */
function withCatalogPrice<T extends CourseDto | PackageDto>(record: T, item: SearchItemDto): T {
  const amount = item.price_amount != null ? Number(item.price_amount) : null;
  if (amount === null || !Number.isFinite(amount) || amount <= 0) return record;
  if (record.current_price?.price === amount) return record;
  return {
    ...record,
    price: amount,
    current_price: { id: 0, price: amount, name: null, active: true, is_main: true, starts_at: null, ends_at: null },
    original_price: null,
  };
}

const B2C_SLUG = /^(course|diploma)-([1-9]\d{0,9})$/;

/**
 * A course/diploma created in the admin catalog has no legacy record, only B2C data; its card is
 * built from the search row itself so a newly published course lists like the others.
 */
function b2cCard(item: SearchItemDto): RailCardVM | null {
  const title = cleanText(item.title);
  const slug = item.slug ?? "";
  const names = [...new Set(item.instructors.map((name) => cleanText(name)).filter((name): name is string => !!name))];
  const amount = item.price_amount != null ? Number(item.price_amount) : null;
  if (
    item.product_type === "consultation" &&
    slug &&
    title &&
    item.status === "published" &&
    isPublishableConsultation({ active: true, name: title })
  ) {
    // Expert-created consultations have a catalog slug, not a legacy numeric id.
    return {
      key: `consultation:${slug}`,
      kind: "consultation",
      id: 0,
      title,
      summary: cleanText(item.description),
      image: item.image ?? null,
      href: routes.consultation(slug),
      tag: "استشارة",
      duration: null,
      courseCount: null,
      instructor: names.length > 1 ? `${names[0]} وآخرون` : (names[0] ?? null),
      instructorAvatar: null,
      price: toPricing(amount, null, item.currency_code, { type: item.product_type, slug }),
      priceAmount: amount,
    };
  }
  if (item.product_type === "live_diploma" && slug && title && item.status === "published") {
    // Listed with the diplomas too: the same product, booked per batch on its live page.
    return {
      key: `live_diploma:${slug}`,
      kind: "live_diploma",
      id: 0,
      title,
      summary: cleanText(item.description),
      image: item.image ?? null,
      // The cohort that was searched for has its own page, whichever one the diploma's page shows.
      href: item.cohort_number ? routes.liveCohort(slug, item.cohort_number) : routes.liveTraining(slug),
      tag: item.cohort_number ? `دبلوم مباشر · ${cohortLabel(item.cohort_number)}` : "دبلوم مباشر",
      duration: null,
      courseCount: null,
      instructor: names.length > 1 ? `${names[0]} وآخرون` : (names[0] ?? null),
      instructorAvatar: null,
      price: toPricing(amount, null, item.currency_code, { type: item.product_type, slug }),
      priceAmount: amount,
    };
  }
  const match = B2C_SLUG.exec(slug);
  if (!match || !title || item.status !== "published") return null;
  const kind = match[1] as "course" | "diploma";
  const id = Number(match[2]);
  return {
    key: `${kind}:${id}`,
    kind,
    id,
    title,
    summary: cleanText(item.description),
    image: item.image ?? null,
    href: productHref(kind, id),
    tag: kind === "diploma" ? "دبلوم" : (cleanText(item.categories[0]) ?? null),
    duration: null,
    courseCount: null,
    instructor: names.length > 1 ? `${names[0]} وآخرون` : (names[0] ?? null),
    instructorAvatar: null,
    price: toPricing(amount, null, item.currency_code, { type: kind, slug }),
    priceAmount: amount,
  };
}

export function mapResults(response: SearchResponse, catalog: SearchCatalog): SearchResultsVM {
  const seen = new Set<string>();
  const cards: ResultCardVM[] = [];
  for (const item of response.items) {
    const card = resultCard(item, catalog);
    if (!card || seen.has(card.key)) continue;
    seen.add(card.key);
    cards.push(card);
  }
  return { cards, total: response.total, pageCount: Math.ceil(response.total / PAGE_SIZE) };
}

/**
 * The spelling notice, mapped to the links the page needs. Null when the API has no correction
 * (a valid query, an older backend, or a failed request), so the section simply disappears.
 */
export function mapCorrection(
  response: SearchResponse | null,
  state: SearchState,
): SearchCorrectionVM | null {
  const query = response?.query;
  const suggestion = response?.suggestion;
  if (!query?.corrected || !suggestion) return null;
  const corrected = query.corrected.trim();
  if (!corrected || corrected.toLowerCase() === query.original.trim().toLowerCase()) return null;

  const applied = query.was_corrected;
  const correctedHref = searchHref({
    ...state,
    q: corrected,
    correction: "auto",
    page: 1,
  });
  const originalHref = applied
    ? searchHref({ ...state, q: query.original, correction: "off", page: 1 })
    : null;

  const alternatives = (query.alternatives ?? [])
    .map((text) => text.trim())
    .filter((text) => text && text.toLowerCase() !== corrected.toLowerCase())
    .slice(0, 2)
    .map((text) => ({
      text,
      href: searchHref({ ...state, q: text, correction: "auto", page: 1 }),
    }));

  return {
    original: query.original,
    corrected,
    confidence: query.correction_confidence,
    applied,
    message: applied ? "showing_results_for" : "did_you_mean",
    correctedHref,
    originalHref,
    alternatives,
  };
}

/** Page heading: what this list is, in the words a learner would search for. */
export function searchHeading(state: SearchState, catalog: SearchCatalog): string {
  if (state.q) return `نتائج البحث عن «${state.q}»`;
  const type = state.type;
  const category = state.categories.length === 1 ? (catalog.categoryNames.get(state.categories[0]) ?? null) : null;
  if (category) return `${typeLabel[type].plural} ${category}`;
  return typeLabel[type].definite;
}
