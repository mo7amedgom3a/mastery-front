"use client";

import { clsx as cn } from "clsx";
import { useRef, useState, type KeyboardEvent } from "react";

import { BidiText } from "@/components/content/bidi";

import { advisorCopy } from "../content/copy";
import { useAdvisorStore } from "../model/store";
import type { AdvisorQuestionGroup } from "../model/types";

/** «الأسئلة الشائعة»: the academy's common questions by topic. Picking one asks it, in general, whatever the chat is about. */
export function CommonQuestions({ groups, idPrefix, onAsk }: { groups: AdvisorQuestionGroup[]; idPrefix: string; onAsk?: () => void }) {
  const busy = useAdvisorStore((state) => state.busy);
  const { ask } = useAdvisorStore.getState();
  const [selected, setSelected] = useState(groups[0]?.id);
  const tabs = useRef<HTMLDivElement>(null);
  const active = groups.find((group) => group.id === selected) ?? groups[0];
  if (!active) return null;

  // Right to left: the left arrow goes to the next topic.
  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === "ArrowLeft" ? 1 : event.key === "ArrowRight" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (groups.indexOf(active) + step + groups.length) % groups.length;
    setSelected(groups[next].id);
    tabs.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[next]?.focus();
  };

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div ref={tabs} role="tablist" aria-label={advisorCopy.suggestionsTitle} onKeyDown={onKeyDown} className="flex flex-wrap gap-1.5">
        {groups.map((group) => {
          const current = group.id === active.id;
          return (
            <button
              key={group.id}
              type="button"
              role="tab"
              id={`${idPrefix}-tab-${group.id}`}
              aria-selected={current}
              aria-controls={`${idPrefix}-panel`}
              tabIndex={current ? 0 : -1}
              onClick={() => setSelected(group.id)}
              className={cn("ma-btn ma-btn--bare ma-btn--sm min-h-11 px-3 text-sm", current ? "bg-accent/10 text-accent" : "text-fg-muted")}
            >
              {group.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${idPrefix}-panel`} aria-labelledby={`${idPrefix}-tab-${active.id}`} className="flex flex-wrap gap-2">
        {active.questions.map((question) => (
          <button
            key={question}
            type="button"
            disabled={busy}
            onClick={() => {
              onAsk?.();
              void ask(question, { suggested: true, product: null });
            }}
            className="ma-btn ma-btn--soft ma-btn--sm h-auto min-h-11 py-2 text-start text-sm leading-6 whitespace-normal"
          >
            <BidiText text={question} />
          </button>
        ))}
      </div>
    </div>
  );
}
