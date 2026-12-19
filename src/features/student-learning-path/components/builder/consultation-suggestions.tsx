"use client";

import { useQuery } from "@tanstack/react-query";
import { MessagesSquare, Plus } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { learningPathQueries, type LearningPath } from "@/lib/api/learning-paths";
import { formatNumber } from "@/lib/format";

import type { Stage } from "../../model/path";
import { money } from "../../ui/price-line";

/**
 * Consultations that fit the path, from the planner's retrieval: add one to a stage (the price updates);
 * the ones already in the path are removed or unticked from their rows.
 */
export function ConsultationSuggestions({
  path,
  stages,
  busy,
  onAdd,
}: {
  path: LearningPath;
  stages: readonly Stage[];
  busy: boolean;
  onAdd: (productId: string, phase: number) => void;
}) {
  const current = stages.find((stage) => stage.status === "current")?.phase ?? stages[0]?.phase ?? 1;
  const [phase, setPhase] = useState(current);
  const suggestions = useQuery(learningPathQueries.suggestions(path.path_id, { kind: "consultation", limit: 4 }));
  const items = suggestions.data ?? [];
  if (suggestions.isPending || items.length === 0) return null;

  return (
    <section aria-labelledby="lp-consultations" className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="lp-consultations" className="m-0 flex items-center gap-2 text-base font-bold">
          <MessagesSquare aria-hidden="true" className="size-4 fill-none text-accent" />
          استشارات تناسب مسارك
        </h2>
        {stages.length > 1 ? (
          <label className="flex items-center gap-2 text-sm text-fg-muted">
            أضف إلى
            <select value={phase} onChange={(event) => setPhase(Number(event.target.value))} className="rounded-ctl border border-line bg-surface px-2 py-1 text-fg">
              {stages.map((stage) => (
                <option key={stage.phase} value={stage.phase}>
                  المرحلة {formatNumber(stage.phase)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.product_id} className="flex flex-col gap-2 rounded-panel border border-line p-3">
            <span className="leading-6 font-bold">{item.title}</span>
            {item.summary ? <span className="line-clamp-2 text-xs leading-5 text-fg-muted">{item.summary}</span> : null}
            <span className="mt-auto flex items-center justify-between gap-2">
              <span className="text-sm">{item.owned ? "مملوكة" : item.price ? money(item.price, item.currency_code) : "مجانية"}</span>
              <Button size="sm" variant="soft" disabled={busy} onClick={() => onAdd(item.product_id, phase)}>
                <Plus aria-hidden="true" className="size-4" />
                أضف
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
