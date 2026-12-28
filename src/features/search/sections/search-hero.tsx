import { Breadcrumbs } from "@/components/ui/breadcrumbs";

import { SearchBox } from "../components/search-box";
import { searchCopy } from "../content/copy";
import { searchCrumbs } from "../model/crumbs";
import type { SearchState } from "../model/params";

type SearchHeroProps = {
  state: SearchState;
  heading: string;
  /** True on the unfiltered listing, where the heading is the page itself. */
  isRoot: boolean;
};

/** Page header on the alt surface: breadcrumb, the H1 for this list and the search box. The type tabs open the results. */
export function SearchHero({ state, heading, isRoot }: SearchHeroProps) {
  return (
    <section aria-labelledby="search-title" className="border-b border-line bg-surface-alt text-fg">
      <div className="ma-container pt-8 pb-10 md:pt-12 md:pb-14">
        <Breadcrumbs items={searchCrumbs(state, heading)} />

        <h1 id="search-title" className="t-section m-0 mt-6 max-w-[24ch] break-words md:mt-8">
          {isRoot ? searchCopy.pageTitle : heading}
        </h1>
        {isRoot ? <p className="t-lead m-0 mt-4 max-w-[60ch]">{searchCopy.lead}</p> : null}

        <div className="mt-8 max-w-[52rem]">
          <SearchBox state={state} />
        </div>
      </div>
    </section>
  );
}
