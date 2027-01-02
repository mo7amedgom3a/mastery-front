import type { Route } from "next";

import type { RailCardVM } from "@/features/product-detail/model/types";

import type { KnownFacets, ProductType, SearchState } from "./params";

/** View models: what the search page renders. Mapped from API DTOs in `mappers.ts`, never used raw. */

export type FacetKey = "category" | "skill" | "tag" | "cohort";

export type FacetOptionVM = {
  code: string;
  label: string;
  /** Products this option would list with the other filters as they are. */
  count: number;
  selected: boolean;
  /** The search with this option switched on (or off, when selected). */
  href: Route;
  /** The target is a listing search engines may index; other combinations are marked nofollow. */
  indexable: boolean;
  /** False for a combination of filters: shown as a button, so crawlers can't walk every combination. */
  linkable: boolean;
};

export type FacetGroupVM = {
  key: FacetKey;
  label: string;
  /** Shown in the chip row. */
  options: FacetOptionVM[];
  /** Behind "show more". */
  more: FacetOptionVM[];
};

export type TrainerOptionVM = {
  id: number;
  name: string;
  /** Products the trainer filter would list for this trainer with the other filters as they are. */
  count: number;
};

/** One result-type tab. */
export type TypeTabVM = {
  type: ProductType;
  label: string;
  href: Route;
  active: boolean;
  /** Products this tab lists with the other filters as they are; null when unknown. */
  count: number | null;
};

export type ActiveFilterVM = {
  key: string;
  label: string;
  /** The search without this filter. */
  href: Route;
};

export type CardTagVM = { label: string; href: Route };

export type ResultCardVM = RailCardVM & { tags: CardTagVM[] };

/** The catalog's facet vocabulary: what exists, what it is called, who teaches. */
export type SearchCatalog = {
  known: KnownFacets;
  categoryNames: ReadonlyMap<string, string>;
  skillNames: ReadonlyMap<string, string>;
  tagNames: ReadonlyMap<string, string>;
  /** How many products carry each tag; rarer tags say more about a product. */
  tagCounts: ReadonlyMap<string, number>;
  /** Listed products per category code (lower case), as the المجال filter counts them. A plain
   * object so the header menu can pass it to client components. */
  categoryCounts: Readonly<Record<string, number>>;
  /** Products in the catalog. */
  productCount: number;
  trainers: TrainerOptionVM[];
  /** Categories by size, for the empty state's suggestions. */
  topCategories: { code: string; label: string }[];
};

export type SearchResultsVM = {
  cards: ResultCardVM[];
  total: number;
  pageCount: number;
};

/** The "did you mean" notice, already turned into the links the page needs. */
export type SearchCorrectionVM = {
  original: string;
  corrected: string;
  confidence: number;
  /** True when the results on screen are for `corrected`, not `original`. */
  applied: boolean;
  message: "did_you_mean" | "showing_results_for";
  correctedHref: Route;
  /** Only set when the results are applied; lets the visitor go back to their words. */
  originalHref: Route | null;
  alternatives: { text: string; href: Route }[];
};

export type SearchViewData = {
  state: SearchState;
  facets: FacetGroupVM[];
  /** False when the facet request failed: chips then list every option, without numbers. */
  countsKnown: boolean;
  activeFilters: ActiveFilterVM[];
  /** Smart search was requested but semantic ranking was unavailable; results are lexical. */
  semanticDegraded: boolean;
  /**
   * The words as typed matched nothing, so the results are from smart search instead (the page
   * never answers a query with an empty list when meaning-based matches exist).
   */
  autoSmart: boolean;
  /** The result-type tabs, with counts when they are known. */
  tabs: TypeTabVM[];
  /** Trainers for the trainer filter, counted over the current filters. */
  trainers: TrainerOptionVM[];
  /** On an empty tab: the other tabs that do have results for this search. */
  otherTabs: TypeTabVM[];
  /** Spelling suggestion from the query-understanding layer, if any. */
  correction: SearchCorrectionVM | null;
  /** Null when the search request failed. */
  results: SearchResultsVM | null;
  /**
   * A typed query on another tab: the live diplomas it matches, shown above the results so a
   * search for «MLTD» finds the live page whatever tab is open. Empty otherwise.
   */
  liveMatches: SearchResultsVM["cards"];
};
