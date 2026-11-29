import { cn } from "@/lib/cn";

import { searchCopy, typeLabel } from "../content/copy";
import {
  PRODUCT_TYPES,
  searchHref,
  withFilters,
  type ProductType,
  type SearchState,
} from "../model/params";
import { FilterLink } from "./search-nav";

const TAB =
  "relative -mb-px shrink-0 border-b-2 px-3 py-3 text-sm font-semibold whitespace-nowrap no-underline transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-4";
const ACTIVE = "border-accent text-fg";
const IDLE = "border-transparent text-fg-muted hover:text-fg";

type SearchTypeTabsProps = {
  state: SearchState;
};

/**
 * The result-type tabs. Each tab is a real search URL (`?type=course`), so it is shareable,
 * crawlable for single-type listings and works without JavaScript. "All" keeps the mixed grid;
 * a type tab lists that type alone, which is what groups the cards together.
 */
export function SearchTypeTabs({ state }: SearchTypeTabsProps) {
  const allActive = state.types.length === 0;

  return (
    <nav aria-label={searchCopy.typeTabsLabel} className="flex overflow-x-auto border-b border-line">
      <FilterLink
        href={searchHref(withFilters(state, { types: [] }))}
        aria-current={allActive ? "page" : undefined}
        className={cn(TAB, allActive ? ACTIVE : IDLE)}
      >
        {searchCopy.allResults}
      </FilterLink>
      {PRODUCT_TYPES.map((type: ProductType) => {
        const active = state.types.length === 1 && state.types[0] === type;
        return (
          <FilterLink
            key={type}
            href={searchHref(withFilters(state, { types: [type] }))}
            aria-current={active ? "page" : undefined}
            className={cn(TAB, active ? ACTIVE : IDLE)}
          >
            {typeLabel[type].plural}
          </FilterLink>
        );
      })}
    </nav>
  );
}
