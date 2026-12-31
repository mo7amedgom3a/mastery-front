"use client";

import { CircleCheck, CircleX, Quote, Sparkles } from "lucide-react";

import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

import type { LabRunAi } from "../api/contract";
import { LabPanel } from "./bits";

/**
 * The AI side of a result: the written review of the run and each AI-graded answer. A criterion
 * counts only with a quote of the learner's own words, shown here so the grade can be checked.
 */
export function AiReview({ ai }: { ai: LabRunAi }) {
  const judgements = ai.judgements ?? [];
  const feedback = ai.feedback?.trim();
  if (!judgements.length && !feedback) return null;
  return (
    <div className="flex flex-col gap-6">
      {feedback ? (
        <LabPanel
          title={
            <span className="inline-flex items-center gap-2">
              <Sparkles className="size-5 text-yellow" aria-hidden /> مراجعة أدائك
            </span>
          }
          subtitle="كتبها الذكاء الاصطناعي من محادثتك وإجاباتك في هذه المحاولة."
        >
          <p className="m-0 text-sm leading-7 whitespace-pre-line">{feedback}</p>
        </LabPanel>
      ) : null}
      {judgements.length ? (
        <LabPanel title="تقييم إجاباتك المفتوحة" subtitle="قيّمها الذكاء الاصطناعي: كل معيار يُحسب فقط باقتباس من كلامك أنت.">
          <ul className="m-0 flex list-none flex-col gap-5 p-0">
            {judgements.map((judgement) => (
              <li key={judgement.id} className="flex flex-col gap-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <strong className="text-sm">{judgement.label || judgement.id}</strong>
                  {judgement.failed ? null : (
                    <span className="text-sm font-semibold tabular-nums">
                      {formatNumber(judgement.points)} من {formatNumber(judgement.max)}
                    </span>
                  )}
                </div>
                {judgement.failed ? (
                  <p className="m-0 rounded-photo bg-surface-alt p-3 text-sm leading-7 text-fg-muted">
                    {judgement.reason === "no_ai"
                      ? "لعبت هذه المحاولة بدون ذكاء اصطناعي، فلم تُقيَّم هذه الإجابة ولم تدخل في نتيجتك."
                      : "تعذّر تقييم هذه الإجابة الآن، فلم تدخل في نتيجتك. أُبلغ فريقنا لمراجعتها."}
                  </p>
                ) : (
                  <ul className="m-0 flex list-none flex-col gap-2 p-0">
                    {judgement.criteria.map((criterion) => {
                      const Icon = criterion.met ? CircleCheck : CircleX;
                      return (
                        <li key={criterion.id} className="flex items-start gap-2 text-sm leading-7">
                          <Icon className={cn("mt-1.5 size-4 shrink-0", criterion.met ? "text-green" : "text-pink")} aria-hidden />
                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <span>
                              <span className="sr-only">{criterion.met ? "تحقق: " : "لم يتحقق: "}</span>
                              {criterion.text}
                            </span>
                            {criterion.met && criterion.evidence ? (
                              <q className="flex items-start gap-1.5 rounded-photo bg-surface-alt px-3 py-1.5 text-[13px] leading-6 text-fg-muted before:content-none after:content-none">
                                <Quote className="mt-1 size-3.5 shrink-0" aria-hidden />
                                <span className="min-w-0 break-words">{criterion.evidence}</span>
                              </q>
                            ) : null}
                          </div>
                          <span className="shrink-0 text-[13px] text-fg-muted tabular-nums">
                            {criterion.met ? `+${formatNumber(criterion.points)}` : formatNumber(0)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </LabPanel>
      ) : null}
    </div>
  );
}
