import { Gift } from "lucide-react";

import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";

import { freeToggleHref, isLinkableState, type SearchState } from "../model/params";
import { FilterToggle } from "./search-nav";

/** "Free only": goes to the search with it toggled, styled like a selected or idle facet chip. */
export function FreeFilterChip({ state, className }: { state: SearchState; className?: string }) {
  return (
    <FilterToggle
      href={freeToggleHref(state)}
      linkable={isLinkableState({ ...state, free: !state.free, priceMin: null, priceMax: null })}
      selected={state.free}
      rel="nofollow"
      className={cn(
        buttonClass({ variant: state.free ? "secondary" : "soft", size: "sm" }),
        "min-h-11 gap-2 max-sm:gap-1 max-sm:px-2.5",
        className,
      )}
    >
      <Gift aria-hidden="true" className="size-4 fill-none" />
      مجاني
    </FilterToggle>
  );
}
