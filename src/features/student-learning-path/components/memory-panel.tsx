"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Brain, LoaderCircle, Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  forgetAllLearningPathMemory,
  forgetLearningPathMemory,
  learningPathKeys,
  learningPathQueries,
  type LearningPathMemory,
} from "@/lib/api/learning-paths";
import { formatNumber } from "@/lib/format";

import { INSIGHT_KIND_LABELS, insightRank } from "../model/labels";

/**
 * What the planner remembers about the student between conversations (pain points, weaknesses,
 * goals, the budget…). The student can remove any fact, or all of them; removed facts are never
 * used again.
 */
export function MemoryPanel() {
  const queryClient = useQueryClient();
  const memory = useQuery(learningPathQueries.memory());
  const [confirmAll, setConfirmAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dropLocally = (memoryId: string | null) =>
    queryClient.setQueryData<LearningPathMemory>(learningPathKeys.memory(), (old) =>
      old ? { ...old, items: memoryId ? old.items.filter((item) => item.memory_id !== memoryId) : [] } : old,
    );

  const forget = useMutation({
    mutationFn: (memoryId: string) => forgetLearningPathMemory(memoryId),
    onSuccess: (_, memoryId) => {
      setError(null);
      dropLocally(memoryId);
    },
    onError: () => setError("تعذّر حذف هذه المعلومة. حاول مجددًا."),
  });

  const forgetAll = useMutation({
    mutationFn: () => forgetAllLearningPathMemory(),
    onSuccess: () => {
      setError(null);
      setConfirmAll(false);
      dropLocally(null);
    },
    onError: () => setError("تعذّر مسح ما يتذكره المخطِّط. حاول مجددًا."),
  });

  if (memory.isPending || memory.isError) return null;
  const items = [...memory.data.items].sort((a, b) => insightRank(a.kind) - insightRank(b.kind));
  const locked = forget.isPending || forgetAll.isPending;

  return (
    <details className="group rounded-panel border border-line p-4">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-base font-bold">
        <Brain aria-hidden="true" className="size-5 text-accent" />
        ما يتذكره المخطِّط عنك
        <span className="text-sm font-normal text-fg-muted">({formatNumber(items.length)})</span>
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        <p className="m-0 text-sm leading-6 text-fg-muted">
          يحفظ المخطِّط ما فهمه عنك ليبني خططك القادمة دون أن يسألك من جديد. احذف أي معلومة لا تريده أن يستخدمها.
        </p>
        {items.length === 0 ? (
          <p className="m-0 text-sm text-fg-muted">لا يتذكر المخطِّط شيئًا عنك بعد.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">
            {items.map((item) => (
              <li key={item.memory_id} className="flex items-start gap-3 py-2 text-sm leading-6">
                <span className="shrink-0 rounded-full bg-surface-alt px-2 py-0.5 text-xs text-fg-muted">{INSIGHT_KIND_LABELS[item.kind] ?? item.kind}</span>
                <span className="min-w-0 flex-1">{item.text}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => forget.mutate(item.memory_id)}
                  disabled={locked}
                  aria-label={`احذف: ${item.text}`}
                >
                  {forget.isPending && forget.variables === item.memory_id ? (
                    <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  ) : (
                    <Trash2 aria-hidden="true" className="size-4" />
                  )}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {error ? (
          <p role="alert" className="m-0 text-sm text-coral">
            {error}
          </p>
        ) : null}
        {items.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {confirmAll ? (
              <>
                <span className="text-sm">سيُمسح كل ما يتذكره المخطِّط عنك نهائيًا. متأكد؟</span>
                <Button size="sm" variant="soft" onClick={() => forgetAll.mutate()} disabled={locked}>
                  {forgetAll.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
                  نعم، امسح الكل
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmAll(false)} disabled={locked}>
                  إلغاء
                </Button>
              </>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setConfirmAll(true)} disabled={locked}>
                امسح كل ما يتذكره
              </Button>
            )}
          </div>
        ) : null}
      </div>
    </details>
  );
}
