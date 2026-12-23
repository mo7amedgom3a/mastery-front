"use client";

import { clsx as cn } from "clsx";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { trackAdvisor } from "@/lib/observability/behavior";

import { advisorCopy } from "../content/copy";
import { productNoun, type FocusProductType } from "../model/product-focus";
import { rehydrateAdvisor, useAdvisorStore } from "../model/store";
import { AdvisorAgent } from "./advisor-agent";
import { isAdvisorHidden } from "./advisor-visibility";
import { ProductQuestions } from "./product-questions";

/**
 * "Ask the advisor about this course": sits in a product page's hero, under the title and facts, and opens
 * the advisor on that product. It also tells the advisor which product the page shows. Hidden where the advisor is
 * (the admin studio's previews render these pages under `/preview`).
 */
export function AskAdvisorBlock({ type, slug, title, className }: { type: FocusProductType; slug: string; title: string; className?: string }) {
  const pathname = usePathname();
  const hidden = isAdvisorHidden(pathname);

  useEffect(() => {
    if (hidden) return;
    const { setPageProduct } = useAdvisorStore.getState();
    let left = false;
    let shown = false;
    // After the saved chat is restored: a change before that would be saved over it.
    void rehydrateAdvisor().then(() => {
      if (left) return;
      shown = true;
      setPageProduct({ type, slug, title });
    });
    return () => {
      left = true;
      if (shown) setPageProduct(null);
    };
  }, [hidden, type, slug, title]);

  if (hidden) return null;

  const heading = advisorCopy.askAbout(productNoun(type));
  return (
    // Not a <section>: the live pages hide sections until they scroll into view.
    <div role="region" aria-label={heading} className={cn("flex w-full max-w-[44rem] min-w-0 flex-col gap-3 rounded-panel border border-line bg-surface p-4 text-fg", className)}>
      <div className="flex items-center gap-3">
        <AdvisorAgent variant="compact" className="size-10 shrink-0" />
        <div className="min-w-0">
          <p className="m-0 leading-7 font-bold">{heading}</p>
          <p className="m-0 text-sm leading-6 text-fg-muted">{type === "subscription" ? advisorCopy.askAboutPlansBody : advisorCopy.askAboutBody}</p>
        </div>
      </div>
      <ProductQuestions
        product={{ type, slug, title }}
        onAsk={(suggestion) => trackAdvisor("ai_advisor_opened", { surface: "product_block", product_type: type, product_slug: slug, suggestion })}
      />
    </div>
  );
}
