import type { Route } from "next";

import { PACKAGES_LISTED } from "@/config/catalog";
import type { SearchOptionsParams, SearchParams } from "@/lib/api/search";

/**
 * The search page's URL contract: one place turns a URL into filters, filters into a URL, and
 * filters into API parameters. Every link, form, redirect and sitemap entry goes through it, so a
 * given set of filters always has exactly one URL.
 */

const ALL_PRODUCT_TYPES = ["course", "diploma", "package", "consultation"] as const;
export type ProductType = (typeof ALL_PRODUCT_TYPES)[number];
/** The types the search page lists. A URL asking for one that isn't here lists the default type. */
export const PRODUCT_TYPES: readonly ProductType[] = ALL_PRODUCT_TYPES.filter((type) => PACKAGES_LISTED || type !== "package");
/**
 * Results are always one type, picked by the tabs: a consultation card and a course card have
 * different shapes, so a mixed grid was ragged. A URL without a type lists courses.
 */
export const DEFAULT_TYPE: ProductType = "course";
/** Live diplomas and the recordings of their cohorts are both listed on this tab, the only one with a cohort filter. */
export const COHORT_TYPE: ProductType = "diploma";

/**
 * Duration is B2C-owned (`b2c.resources.duration_minutes`, editable by admins) and filtered/sorted in
 * SQL, so it is correct regardless of the legacy sync. Semantic search does not index duration, so a
 * duration filter or sort always uses the lexical path.
 */
export const DURATION_FILTER_ENABLED = true;

/**
 * `relevance` is the default: ranked by the query, or newest first when there is none. "Newest"
 * is not offered on its own: the API can't apply it to a ranked (hybrid) result list.
 */
const BASE_SORTS = ["relevance", "price_asc", "price_desc"] as const;
const DURATION_SORTS = ["duration_asc", "duration_desc"] as const;
export type SearchSort = (typeof BASE_SORTS)[number] | (typeof DURATION_SORTS)[number];
export const SORTS: readonly SearchSort[] = DURATION_FILTER_ENABLED ? [...BASE_SORTS, ...DURATION_SORTS] : BASE_SORTS;

/**
 * `lexical` is the default (smart search off); `hybrid` is smart search, switched on by the
 * visitor; `semantic` is URL-only.
 */
export const SEARCH_MODES = ["lexical", "hybrid", "semantic"] as const;
export type SearchMode = (typeof SEARCH_MODES)[number];
export const DEFAULT_MODE: SearchMode = "lexical";

/**
 * `auto` lets the API suggest a spelling and use it only when the original has no results.
 * `off` is the visitor's explicit "search for what I typed" choice; it is URL-only and is
 * deliberately dropped when they edit the query.
 */
export type CorrectionMode = "auto" | "off";
export const DEFAULT_CORRECTION: CorrectionMode = "auto";

export const PAGE_SIZE = 24;
const MAX_PAGE = 500;
const MAX_QUERY_LENGTH = 200;
const MAX_VALUES_PER_FACET = 12;
const MAX_AMOUNT = 1_000_000;
/** Category, skill and tag codes: `legacy-category-27`, `marketing/digital-marketing`, `data-analysis`. */
const SLUG = /^[a-z0-9][a-z0-9/_.-]{0,79}$/;
/** Tags are what admins type, so Arabic and spaces are fine: `sales`, `تسويق رقمي`. */
const TAG = /^[\p{L}\p{N}][\p{L}\p{N}\p{M} _./&+#-]{0,159}$/u;

export type SearchState = {
  q: string;
  /** The tab: one product type, never a mix. */
  type: ProductType;
  categories: string[];
  skills: string[];
  tags: string[];
  /** Legacy trainer ids. */
  trainers: number[];
  /** Live cohort numbers: open now, or sold as a recording. Diplomas only; always empty on the other tabs. */
  cohorts: number[];
  /** Only products taught by an expert trainer. */
  expert: boolean;
  /** Only free products (checkout price 0). Replaces the price range while on. */
  free: boolean;
  priceMin: number | null;
  priceMax: number | null;
  hoursMin: number | null;
  hoursMax: number | null;
  sort: SearchSort;
  mode: SearchMode;
  correction: CorrectionMode;
  /** 1-based. */
  page: number;
};

export const emptySearchState: SearchState = {
  q: "",
  type: DEFAULT_TYPE,
  categories: [],
  skills: [],
  tags: [],
  trainers: [],
  cohorts: [],
  expert: false,
  free: false,
  priceMin: null,
  priceMax: null,
  hoursMin: null,
  hoursMax: null,
  sort: "relevance",
  mode: DEFAULT_MODE,
  correction: DEFAULT_CORRECTION,
  page: 1,
};

export type RawSearchParams = Record<string, string | string[] | undefined>;

function values(raw: RawSearchParams, key: string): string[] {
  const value = raw[key];
  const list = value === undefined ? [] : Array.isArray(value) ? value : [value];
  // `a,b` is accepted next to repeated params, so hand-written links are forgiving.
  return list.flatMap((item) => item.split(",")).map((item) => item.trim()).filter(Boolean);
}

function first(raw: RawSearchParams, key: string): string {
  const value = raw[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

/** Facet values in one fixed order: `skill=a&skill=b` and `skill=b&skill=a` are the same page and cache entry. */
function inOrder<T extends string | number>(items: readonly T[]): T[] {
  return items.toSorted((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

function unique<T extends string | number>(items: T[]): T[] {
  return inOrder([...new Set(items)].slice(0, MAX_VALUES_PER_FACET));
}

function slugs(raw: RawSearchParams, key: string, pattern: RegExp = SLUG): string[] {
  return unique(
    values(raw, key)
      .map((value) => value.replace(/\s+/g, " ").toLowerCase())
      .filter((value) => pattern.test(value)),
  );
}

function amount(raw: RawSearchParams, key: string): number | null {
  const text = first(raw, key);
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 && value <= MAX_AMOUNT ? value : null;
}

/** Low/high pair in order, whichever way round it was typed. */
function range(min: number | null, max: number | null): [number | null, number | null] {
  return min !== null && max !== null && min > max ? [max, min] : [min, max];
}

function isOneOf<T extends string>(list: readonly T[], value: string): value is T {
  return (list as readonly string[]).includes(value);
}

/** Reads a URL's query into filters. Anything malformed is dropped rather than rejected. */
export function parseSearchParams(raw: RawSearchParams): SearchState {
  const q = first(raw, "q").replace(/\s+/g, " ").slice(0, MAX_QUERY_LENGTH);
  // Old links may name several types (`type=course&type=diploma`); the first known one wins.
  const type = values(raw, "type")
    .map((value) => value.toLowerCase())
    .find((value): value is ProductType => isOneOf(PRODUCT_TYPES, value));
  // Links from the old site and the landing page name a category by its legacy id.
  const categories = slugs(
    { category: values(raw, "category").map((value) => (/^\d+$/.test(value) ? `legacy-category-${value}` : value)) },
    "category",
  );
  const trainers = unique(
    values(raw, "trainer")
      .filter((value) => /^[1-9]\d{0,8}$/.test(value))
      .map(Number),
  );
  const cohorts = type === COHORT_TYPE ? unique(values(raw, "cohort").filter((value) => /^[1-9]\d{0,3}$/.test(value)).map(Number)) : [];
  const free = first(raw, "free") === "1";
  // "Free" already pins the price, so a range next to it is dropped instead of contradicting it.
  const [priceMin, priceMax] = free ? [null, null] : range(amount(raw, "price_min"), amount(raw, "price_max"));
  const [hoursMin, hoursMax] = DURATION_FILTER_ENABLED
    ? range(amount(raw, "hours_min"), amount(raw, "hours_max"))
    : [null, null];
  const sort = first(raw, "sort");
  const mode = first(raw, "mode");
  const correction: CorrectionMode = first(raw, "correction") === "off" ? "off" : DEFAULT_CORRECTION;
  const page = /^\d{1,4}$/.test(first(raw, "page")) ? Number(first(raw, "page")) : 1;

  return {
    q,
    type: type ?? DEFAULT_TYPE,
    categories,
    skills: slugs(raw, "skill"),
    tags: slugs(raw, "tag", TAG),
    trainers,
    cohorts,
    expert: first(raw, "expert") === "1",
    free,
    priceMin,
    priceMax,
    hoursMin,
    hoursMax,
    sort: isOneOf(SORTS, sort) ? sort : "relevance",
    mode: isOneOf(SEARCH_MODES, mode) ? mode : DEFAULT_MODE,
    correction,
    page: Math.min(Math.max(page, 1), MAX_PAGE),
  };
}

export type KnownFacets = {
  categories: ReadonlySet<string>;
  skills: ReadonlySet<string>;
  tags: ReadonlySet<string>;
  trainers: ReadonlySet<number>;
  cohorts: ReadonlySet<number>;
};

/** Drops facet values the catalog doesn't have (typos, removed categories, made-up values). */
export function keepKnownFacets(state: SearchState, known: KnownFacets): SearchState {
  return {
    ...state,
    categories: state.categories.filter((value) => known.categories.has(value)),
    skills: state.skills.filter((value) => known.skills.has(value)),
    tags: state.tags.filter((value) => known.tags.has(value)),
    trainers: state.trainers.filter((value) => known.trainers.has(value)),
    cohorts: state.cohorts.filter((value) => known.cohorts.has(value)),
  };
}

/** Query-string pairs for a state, in canonical order, defaults left out. */
export function searchEntries(state: SearchState): [string, string][] {
  const entries: [string, string][] = [];
  if (state.q) entries.push(["q", state.q]);
  // Always written, so `/search` and `/search?type=course` share one canonical URL (the latter).
  entries.push(["type", state.type]);
  for (const category of inOrder(state.categories)) entries.push(["category", category]);
  for (const skill of inOrder(state.skills)) entries.push(["skill", skill]);
  for (const tag of inOrder(state.tags)) entries.push(["tag", tag]);
  for (const trainer of inOrder(state.trainers)) entries.push(["trainer", String(trainer)]);
  // Only diplomas have cohorts: switching to another tab drops the filter.
  if (state.type === COHORT_TYPE) for (const cohort of inOrder(state.cohorts)) entries.push(["cohort", String(cohort)]);
  if (state.expert) entries.push(["expert", "1"]);
  if (state.free) entries.push(["free", "1"]);
  if (state.priceMin !== null) entries.push(["price_min", String(state.priceMin)]);
  if (state.priceMax !== null) entries.push(["price_max", String(state.priceMax)]);
  if (state.hoursMin !== null) entries.push(["hours_min", String(state.hoursMin)]);
  if (state.hoursMax !== null) entries.push(["hours_max", String(state.hoursMax)]);
  if (state.sort !== "relevance") entries.push(["sort", state.sort]);
  if (state.mode !== DEFAULT_MODE) entries.push(["mode", state.mode]);
  // Only meaningful with a query, and only on the explicit "search for what I typed" page.
  if (state.q && state.correction === "off") entries.push(["correction", "off"]);
  if (state.page > 1) entries.push(["page", String(state.page)]);
  return entries;
}

export const SEARCH_PATH = "/search";

/** The one URL for a state. Slashes in skill codes stay readable (`skill=marketing/sales`). */
export function searchHref(state: SearchState): Route {
  const query = new URLSearchParams(searchEntries(state)).toString().replaceAll("%2F", "/");
  return (query ? `${SEARCH_PATH}?${query}` : SEARCH_PATH) as Route;
}

/** The search with "free only" switched; switching it on clears any price range. */
export function freeToggleHref(state: SearchState): Route {
  return searchHref(withFilters(state, { free: !state.free, priceMin: null, priceMax: null }));
}

/** A changed filter always starts again from the first page. */
export function withFilters(state: SearchState, patch: Partial<Omit<SearchState, "page">>): SearchState {
  return { ...state, ...patch, page: 1 };
}

export function toggled<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

/** Everything but the query text, tab, sort and mode: what "clear filters" removes. */
export function hasFilters(state: SearchState): boolean {
  return (
    state.categories.length > 0 ||
    state.skills.length > 0 ||
    state.tags.length > 0 ||
    state.trainers.length > 0 ||
    state.cohorts.length > 0 ||
    state.expert ||
    state.free ||
    state.priceMin !== null ||
    state.priceMax !== null ||
    state.hoursMin !== null ||
    state.hoursMax !== null
  );
}

export function clearFilters(state: SearchState): SearchState {
  return {
    ...emptySearchState,
    q: state.q,
    type: state.type,
    sort: state.sort,
    mode: state.mode,
    correction: state.correction,
  };
}

/**
 * Listings worth a place in search engines: one product type, alone or in one category. Keyword
 * searches and every finer combination are thin or duplicate, so they stay out.
 */
export function isIndexableState(state: SearchState): boolean {
  return (
    !state.q &&
    state.categories.length <= 1 &&
    state.skills.length === 0 &&
    state.tags.length === 0 &&
    state.trainers.length === 0 &&
    state.cohorts.length === 0 &&
    !state.expert &&
    !state.free &&
    state.priceMin === null &&
    state.priceMax === null &&
    state.hoursMin === null &&
    state.hoursMax === null &&
    state.sort === "relevance" &&
    state.mode === DEFAULT_MODE
  );
}

/**
 * `rel` for a link to the search page from anywhere on the site. robots.txt closes the never-indexed
 * filter pages, and a followed link to a closed page can still put its bare address in Google's index
 * ("Indexed, though blocked by robots.txt"). Links to any other page get no `rel`.
 */
export function searchLinkRel(href: string): "nofollow" | undefined {
  const [path, query = ""] = href.split("#")[0].split("?");
  if (path !== SEARCH_PATH) return undefined;
  const raw: Record<string, string[]> = {};
  new URLSearchParams(query).forEach((value, key) => (raw[key] ??= []).push(value));
  return isIndexableState(parseSearchParams(raw)) ? undefined : "nofollow";
}

/**
 * Whether a filter chip may be a real link. The facets combine into tens of millions of pages, and a
 * crawler that ignores `nofollow` walked them day and night (December 2026: 96% of all API requests).
 * So a crawler can follow a link to one filter value, never to a combination; those chips are buttons.
 */
export function isLinkableState(state: SearchState): boolean {
  const values = state.categories.length + state.skills.length + state.tags.length + state.trainers.length + state.cohorts.length;
  const ranges = [state.priceMin, state.priceMax, state.hoursMin, state.hoursMax].some((value) => value !== null);
  return values + Number(Boolean(state.q)) + Number(state.expert) + Number(state.free) + Number(ranges) <= 1;
}

/**
 * Whether the API responses for this state may be kept in the shared server cache. Free-form
 * input (query text, numeric ranges) has an unbounded key space and is never cached; facet-only
 * states are bounded by the catalog once `keepKnownFacets` has run.
 */
export function isCacheableState(state: SearchState): boolean {
  return (
    !state.q &&
    state.priceMin === null &&
    state.priceMax === null &&
    state.hoursMin === null &&
    state.hoursMax === null
  );
}

/** The structured filters, shared by the result and the facet requests. */
function filterParams(state: SearchState) {
  return {
    product_type: [state.type],
    category: state.categories,
    skill: state.skills,
    tag: state.tags,
    trainer_id: state.trainers,
    cohort: state.type === COHORT_TYPE ? state.cohorts : [],
    expert_instructor_only: state.expert || undefined,
    min_price: state.free ? undefined : (state.priceMin ?? undefined),
    max_price: state.free ? 0 : (state.priceMax ?? undefined),
    min_duration_minutes: state.hoursMin === null ? undefined : Math.round(state.hoursMin * 60),
    max_duration_minutes: state.hoursMax === null ? undefined : Math.round(state.hoursMax * 60),
  } satisfies SearchOptionsParams;
}

export function toSearchApiParams(state: SearchState): SearchParams {
  return {
    ...filterParams(state),
    q: state.q || undefined,
    sort: state.sort,
    search_mode: state.mode,
    correction: state.q && state.correction === "off" ? "off" : undefined,
    // The page is rendered on the server for every visitor: the server's own request history
    // must not re-rank their results, and pages must keep one order.
    personalize: false,
    limit: PAGE_SIZE,
    offset: (state.page - 1) * PAGE_SIZE,
  };
}

/** API maximum for facet lists. */
const OPTIONS_LIMIT = 500;

export function toOptionsApiParams(state: SearchState): SearchOptionsParams {
  // Trainer names come from the base catalog; repeating every biography here was 95% of the reply.
  return { ...filterParams(state), include_instructors: false, limit: OPTIONS_LIMIT };
}

export const baseOptionsApiParams: SearchOptionsParams = { limit: OPTIONS_LIMIT };
