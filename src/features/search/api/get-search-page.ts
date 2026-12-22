import "server-only";

import { cache } from "react";

import { isSearchSpellCorrectionEnabled } from "@/config/env";
import type { ApiRequestOptions } from "@/lib/api/client";
import { getSearchOptions, searchProducts, type SearchResponse } from "@/lib/api/search";
import { cachedRead, valueOf } from "@/lib/api/server-cache";

import {
  emptyCatalog,
  mapActiveFilters,
  mapCatalog,
  mapCorrection,
  mapFacets,
  mapResults,
  mapTabs,
  mapTrainers,
} from "../model/mappers";
import {
  PRODUCT_TYPES,
  baseOptionsApiParams,
  isCacheableState,
  keepKnownFacets,
  parseSearchParams,
  toOptionsApiParams,
  toSearchApiParams,
  type RawSearchParams,
  type SearchState,
} from "../model/params";
import type { SearchCatalog, SearchViewData } from "../model/types";

/** Cache tag for on-demand refresh; `cachedRead` also adds the shared catalog tag. */
const SEARCH_CACHE_TAG = "search";
const CATALOG_REVALIDATE_SECONDS = 600;
const RESULTS_REVALIDATE_SECONDS = 300;

const catalogRead = cachedRead(CATALOG_REVALIDATE_SECONDS, [SEARCH_CACHE_TAG]);
const resultsRead = cachedRead(RESULTS_REVALIDATE_SECONDS, [SEARCH_CACHE_TAG]);
/** Free-form searches are never stored: their key space is unbounded. */
const uncachedRead: ApiRequestOptions = { cache: "no-store" };

/**
 * The facet vocabulary (every category, skill, tag and trainer). One cached request shared by the
 * page, its metadata and the sitemap; an empty catalog when the API is down, so the page still renders.
 */
export const getSearchCatalog = cache(async (): Promise<SearchCatalog> => {
  try {
    return mapCatalog(await getSearchOptions(baseOptionsApiParams, catalogRead));
  } catch (error) {
    console.error("[api] search options request failed", error);
    return emptyCatalog;
  }
});

/** Filters for a URL, with facet values the catalog doesn't know removed. */
export async function resolveSearchState(raw: RawSearchParams): Promise<{ state: SearchState; catalog: SearchCatalog }> {
  const catalog = await getSearchCatalog();
  const parsed = parseSearchParams(raw);
  // With no catalog (API down) values can't be checked; they were already shape-checked.
  const state = catalog === emptyCatalog ? parsed : keepKnownFacets(parsed, catalog.known);
  return { state, catalog };
}

type SearchRun = {
  response: SearchResponse;
  /** The words as typed found nothing, so `response` is the smart (hybrid) search instead. */
  autoSmart: boolean;
};

/**
 * One results request. A typed query that the word match (lexical) answers with nothing is asked
 * again by meaning (hybrid), so a visitor never lands on an empty page when smart search has
 * matches. Lexical stays the default because it is exact and fast; the retry only costs on misses.
 */
async function runSearch(state: SearchState, read: ApiRequestOptions, limit?: number): Promise<SearchRun> {
  const params = { ...toSearchApiParams(state), ...(limit ? { limit, offset: 0 } : {}) };
  const response = await searchProducts(params, read);
  if (!state.q || state.mode !== "lexical" || response.total > 0) return { response, autoSmart: false };
  try {
    const smart = await searchProducts({ ...params, search_mode: "hybrid" }, read);
    return smart.total > 0 ? { response: smart, autoSmart: true } : { response, autoSmart: false };
  } catch (error) {
    // The word match already answered; an empty list beats an error page.
    console.error("[api] smart search fallback failed", error);
    return { response, autoSmart: false };
  }
}

/**
 * On an empty tab with a query: the other tabs that have results for it, counted the way they
 * would list (word match, then meaning). Only paid on a miss.
 */
async function otherTabTotals(state: SearchState, read: ApiRequestOptions): Promise<Map<string, number>> {
  const others = PRODUCT_TYPES.filter((type) => type !== state.type);
  const runs = await Promise.allSettled(others.map((type) => runSearch({ ...state, type, page: 1 }, read, 1)));
  const totals = new Map<string, number>();
  runs.forEach((run, index) => {
    if (run.status === "fulfilled" && run.value.response.total > 0) totals.set(others[index], run.value.response.total);
  });
  return totals;
}

/** Live diplomas shown above the results of a typed search, at most this many. */
const LIVE_MATCHES = 3;

/**
 * The live diplomas a typed query matches by its words (the query alone: the tab's filters are for
 * the tab). Only on the first page of a tab other than diplomas, which lists them itself. Never
 * fails the page.
 */
async function liveMatches(state: SearchState, read: ApiRequestOptions, catalog: SearchCatalog) {
  if (!state.q || state.page !== 1 || state.type === "diploma") return [];
  try {
    const response = await searchProducts(
      {
        q: state.q,
        product_type: ["live_diploma"],
        search_mode: "lexical",
        correction: state.correction === "off" ? "off" : undefined,
        personalize: false,
        limit: LIVE_MATCHES,
        offset: 0,
      },
      read,
    );
    return mapResults(response, catalog).cards.filter((card) => card.kind === "live_diploma");
  } catch (error) {
    console.error("[api] live diploma matches failed", error);
    return [];
  }
}

/**
 * Results and facet counts for a state, requested in parallel. Each fails on its own: without
 * results the page says so, without counts the chips fall back to the full vocabulary.
 */
export async function getSearchView(state: SearchState, catalog: SearchCatalog): Promise<SearchViewData> {
  const read = isCacheableState(state) ? resultsRead : uncachedRead;
  const [results, options, live] = await Promise.allSettled([
    runSearch(state, read),
    // Always scoped: the tab (product type) is a filter on every page.
    getSearchOptions(toOptionsApiParams(state), read),
    liveMatches(state, read, catalog),
  ]);

  const run = valueOf(results, "search");
  const response = run?.response ?? null;
  const counts = valueOf(options, "search facet counts");
  // The generated OpenAPI types predate this field; the API always sends it now.
  const semanticUsed = (response as { semantic_used?: boolean } | null)?.semantic_used !== false;
  const empty = response !== null && response.total === 0;
  const otherTotals = empty && state.q ? await otherTabTotals(state, read) : null;
  // Facet counts ignore the query text: on a keyword search the tabs carry no numbers.
  const tabs = mapTabs(state, state.q ? null : counts);
  const otherTabs = otherTotals
    ? tabs.filter((tab) => otherTotals.has(tab.type)).map((tab) => ({ ...tab, count: otherTotals.get(tab.type) ?? null }))
    : empty
      ? tabs.filter((tab) => !tab.active && (tab.count ?? 0) > 0)
      : [];
  return {
    state,
    facets: mapFacets(state, catalog, counts),
    countsKnown: counts !== null,
    activeFilters: mapActiveFilters(state, catalog),
    // Without a query there is nothing to embed: the API browses the catalog by keyword and says
    // semantic_used=false on purpose. Only a typed query that missed semantic search is degraded.
    semanticDegraded: Boolean(state.q) && (state.mode !== "lexical" || Boolean(run?.autoSmart)) && response !== null && !semanticUsed,
    autoSmart: Boolean(run?.autoSmart),
    tabs,
    trainers: mapTrainers(state, catalog, counts),
    otherTabs,
    correction: isSearchSpellCorrectionEnabled() ? mapCorrection(response, state) : null,
    results: response ? mapResults(response, catalog) : null,
    liveMatches: live.status === "fulfilled" ? live.value : [],
  };
}
