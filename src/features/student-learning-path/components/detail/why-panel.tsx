"use client";

import { ChevronDown, Lightbulb } from "lucide-react";
import { useEffect, useId, useState } from "react";

import type { LearningPath } from "@/lib/api/learning-paths";
import { cn } from "@/lib/cn";

import { INSIGHT_KIND_LABELS, insightRank } from "../../model/labels";
import { whySeenKey } from "../../model/path";

/** «لماذا صممنا هذا المسار لك؟»: open the first time the student sees a path, folded after that. */
export function WhyPanel({ path }: { path: LearningPath }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const insights = [...(path.insights ?? [])].sort((a, b) => insightRank(a.kind) - insightRank(b.kind));

  useEffect(() => {
    try {
      const key = whySeenKey(path.path_id);
      if (window.localStorage.getItem(key)) return;
      window.localStorage.setItem(key, "1");
      // First visit only; read after mount so the server render stays folded.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOpen(true);
    } catch {
      // Storage blocked: stay folded.
    }
  }, [path.path_id]);

  if (!path.summary && insights.length === 0) return null;
  return (
    <div className="rounded-panel border border-line bg-surface-alt/60">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full cursor-pointer items-center gap-2 p-4 text-start font-bold"
      >
        <Lightbulb aria-hidden="true" className="size-4 fill-none text-accent" />
        لماذا صممنا هذا المسار لك؟
        <ChevronDown aria-hidden="true" className={cn("ms-auto size-4 text-fg-muted transition-transform", open && "rotate-180")} />
      </button>
      {open ? (
        <div id={panelId} className="flex flex-col gap-3 px-4 pb-4 text-sm leading-6">
          {path.summary ? <p className="m-0 text-fg-muted">{path.summary}</p> : null}
          {insights.length > 0 ? (
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {insights.map((item) => (
                <li key={`${item.kind}-${item.text}`} className="flex flex-wrap items-baseline gap-2">
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-xs",
                      item.kind === "pain_point" || item.kind === "weakness" ? "bg-coral/10 text-coral" : item.kind === "strength" ? "bg-green/15" : "bg-surface text-fg-muted",
                    )}
                  >
                    {INSIGHT_KIND_LABELS[item.kind] ?? item.kind}
                  </span>
                  <span className="min-w-0 flex-1">{item.text}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
