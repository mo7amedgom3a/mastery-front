import { ScrollArrows } from "@/components/ui/scroll-arrows";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

import { searchCopy } from "../content/copy";
import type { TypeTabVM } from "../model/types";
import { FilterLink } from "./search-nav";

const TAB =
  "relative inline-flex min-h-12 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-semibold whitespace-nowrap no-underline transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-4 sm:text-base";
const ACTIVE = "border-accent text-fg";
const IDLE = "border-transparent text-fg-muted hover:border-line-strong hover:text-fg";

const COUNT = "grid min-w-6 place-items-center rounded-full px-1.5 text-xs leading-5 font-bold tabular-nums";

/**
 * The result-type tabs. There is no "all" tab: each tab lists one type, so cards of one shape sit
 * together (a consultation card is taller than a course card). Every tab is a real search URL
 * (`?type=diploma`), so it is shareable, crawlable and works without JavaScript; switching keeps
 * the query and the other filters.
 */
export function SearchTypeTabs({ tabs }: { tabs: TypeTabVM[] }) {
  return (
    <ScrollArrows className="border-b border-line">
    <nav aria-label={searchCopy.typeTabsLabel} className="-mb-px flex overflow-x-auto">
      {tabs.map((tab) => (
        <FilterLink
          key={tab.type}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
          className={cn(TAB, tab.active ? ACTIVE : IDLE)}
        >
          {tab.label}
          {tab.count !== null ? (
            <span
              aria-label={`${tab.count} نتيجة`}
              className={cn(COUNT, tab.active ? "bg-accent text-on-accent" : "bg-surface-alt text-fg-muted")}
            >
              {formatNumber(tab.count)}
            </span>
          ) : null}
        </FilterLink>
      ))}
    </nav>
    </ScrollArrows>
  );
}
