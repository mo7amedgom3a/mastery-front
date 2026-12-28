import { Suspense } from "react";

import { SearchNavProvider } from "./components/search-nav";
import { categoryGuide } from "./content/category-guides";
import { emptySearchState, isIndexableState, searchHref, type SearchState } from "./model/params";
import type { SearchCatalog } from "./model/types";
import { CategoryGuide } from "./sections/category-guide";
import { SearchHero } from "./sections/search-hero";
import { SearchResults, SearchResultsSkeleton } from "./sections/search-results";

type SearchPageProps = {
  state: SearchState;
  catalog: SearchCatalog;
  heading: string;
};

/**
 * The catalog listing for every product type. The header (heading and search box) renders at once;
 * the chips and results stream in behind a skeleton on the first load, and are replaced in place
 * on every later filter change.
 */
export function SearchPage({ state, catalog, heading }: SearchPageProps) {
  const isRoot = searchHref({ ...state, page: 1 }) === searchHref(emptySearchState);
  // Only on the field's own listing: a filtered or later page would repeat the same text.
  const guide = state.type === "course" && state.page === 1 && isIndexableState(state) ? categoryGuide(state.categories[0]) : null;
  return (
    <SearchNavProvider>
      <SearchHero state={state} heading={heading} isRoot={isRoot} />
      <div className="ma-section pt-8 md:pt-10">
        <div className="ma-container">
          <Suspense fallback={<SearchResultsSkeleton state={state} />}>
            <SearchResults state={state} catalog={catalog} heading={heading} isRoot={isRoot} />
          </Suspense>
        </div>
      </div>
      {guide ? <CategoryGuide guide={guide} heading={heading} /> : null}
    </SearchNavProvider>
  );
}
