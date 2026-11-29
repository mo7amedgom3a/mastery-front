"use client";

import { Sparkles } from "lucide-react";

import { trackSearchCorrection } from "@/lib/observability/behavior";

import { correctionCopy } from "../content/copy";
import type { SearchCorrectionVM } from "../model/types";
import { FilterLink } from "./search-nav";

const LINK =
  "font-bold text-ink underline decoration-1 underline-offset-4 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/**
 * The "did you mean" notice above the results. `did_you_mean` means the cards are still for the
 * original words; `showing_results_for` means the API used the corrected query and offers a way
 * back. Both links are ordinary search URLs, so they work without JavaScript and are shareable.
 */
export function SearchCorrectionNotice({ correction }: { correction: SearchCorrectionVM }) {
  const track = (
    action: "did_you_mean" | "search_instead" | "alternative",
    corrected: string,
  ) =>
    trackSearchCorrection({
      query: correction.original,
      corrected,
      action,
      confidence: correction.confidence,
    });

  return (
    <aside
      aria-label={correctionCopy.label}
      className="mb-4 flex items-start gap-3 rounded-panel border border-line bg-surface-alt px-4 py-3 text-sm leading-7"
    >
      <span
        aria-hidden="true"
        className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-accent"
      >
        <Sparkles className="size-4" />
      </span>
      <div className="min-w-0">
        {correction.message === "did_you_mean" ? (
          <p className="m-0">
            {correctionCopy.didYouMeanPrefix}{" "}
            <FilterLink
              href={correction.correctedHref}
              rel="nofollow"
              className={LINK}
              onClick={() => track("did_you_mean", correction.corrected)}
            >
              «{correction.corrected}»
            </FilterLink>
            ؟
          </p>
        ) : (
          <p className="m-0">
            {correctionCopy.showingResultsForPrefix}{" "}
            <strong className="font-bold">«{correction.corrected}»</strong>.
            {correction.originalHref ? (
              <>
                {" "}
                <FilterLink
                  href={correction.originalHref}
                  rel="nofollow"
                  className={LINK}
                  onClick={() => track("search_instead", correction.original)}
                >
                  {correctionCopy.searchInsteadPrefix} «{correction.original}»
                </FilterLink>
              </>
            ) : null}
          </p>
        )}
        {correction.alternatives.length > 0 ? (
          <p className="m-0 mt-1 text-fg-muted">
            {correctionCopy.alternatives}{" "}
            {correction.alternatives.map((alternative, index) => (
              <span key={alternative.text}>
                {index > 0 ? "، " : null}
                <FilterLink
                  href={alternative.href}
                  rel="nofollow"
                  className={LINK}
                  onClick={() => track("alternative", alternative.text)}
                >
                  «{alternative.text}»
                </FilterLink>
              </span>
            ))}
          </p>
        ) : null}
      </div>
    </aside>
  );
}
