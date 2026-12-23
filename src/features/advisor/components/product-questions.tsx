"use client";

import { advisorCopy } from "../content/copy";
import { focusAdvisorInput } from "../model/ids";
import { FIELD_QUESTION_START, productQuestion, productSuggestions, type AdvisorProductFocus, type ProductSuggestion } from "../model/product-focus";
import { useAdvisorStore } from "../model/store";

/**
 * The suggested questions about a product, plus "does it help in my field?", which opens the chat with
 * the question started. Used by the product page's block and inside the panel.
 */
export function ProductQuestions({ product, onAsk }: { product: AdvisorProductFocus; onAsk?: (question: ProductSuggestion | "field") => void }) {
  const { ask, openAbout } = useAdvisorStore.getState();

  const pick = (suggestion: ProductSuggestion) => {
    onAsk?.(suggestion);
    openAbout(product);
    void ask(productQuestion(suggestion, product.type), { suggestion });
  };

  const askField = () => {
    onAsk?.("field");
    openAbout(product, FIELD_QUESTION_START);
    // Already open: the panel's own focus on opening has passed.
    requestAnimationFrame(focusAdvisorInput);
  };

  const chip = "ma-btn ma-btn--soft ma-btn--sm h-auto min-h-11 py-2 text-start text-sm leading-6 whitespace-normal";
  return (
    <div className="flex flex-wrap gap-2">
      {productSuggestions(product.type).map(({ id, label }) => (
        <button key={id} type="button" onClick={() => pick(id)} className={chip}>
          {label}
        </button>
      ))}
      <button type="button" onClick={askField} className={chip}>
        {advisorCopy.askField}
      </button>
    </div>
  );
}
