"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Layers } from "lucide-react";

import { BidiText } from "@/components/content/bidi";
import { dismissStudyTopic, studyKeys, studyQueries, type StudyWeakTopic } from "@/lib/api/study";
import { cn } from "@/lib/cn";
import { formatCount, formatNumber } from "@/lib/format";

import { CARD_FORMS, citedAt } from "../model/copy";

/** The cards whose day has come, from every deck. Nothing when there are none. */
export function DueCards({ current, onOpen }: { current: boolean; onOpen: () => void }) {
  const { data } = useQuery(studyQueries.dueCards());
  const count = data ? data.due + data.new : 0;
  if (count === 0) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={current ? "true" : undefined}
      className={cn("flex min-h-14 w-full shrink-0 cursor-pointer items-center gap-3 rounded-ctl border border-line p-3 text-start font-[inherit] text-fg hover:border-fg", current ? "bg-(--fill-soft)" : "bg-transparent")}
    >
      <Layers aria-hidden="true" className="size-5 shrink-0 text-fg-muted" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold">بطاقات اليوم</span>
        <span className="block text-xs leading-5 text-fg-muted">{formatCount(count, CARD_FORMS)} للمراجعة</span>
      </span>
      <ChevronLeft aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
    </button>
  );
}

/** What the student got wrong lately, with the lesson and minute to go back to. */
export function WeakTopics({ onAsk, askBlocked }: { onAsk: (topic: StudyWeakTopic) => void; askBlocked: string | null }) {
  const queryClient = useQueryClient();
  const { data } = useQuery(studyQueries.weakTopics());
  const dismiss = useMutation({
    mutationFn: dismissStudyTopic,
    onMutate: async (name: string) => {
      await queryClient.cancelQueries({ queryKey: studyKeys.weakTopics() });
      queryClient.setQueryData<StudyWeakTopic[]>(studyKeys.weakTopics(), (list) => list?.filter((topic) => topic.topic !== name));
    },
    onError: () => queryClient.invalidateQueries({ queryKey: studyKeys.weakTopics() }),
  });
  if (!data?.length) return null;
  return (
    <section aria-labelledby="study-weak-title" className="flex flex-col gap-1">
      <h3 id="study-weak-title" className="m-0 mb-1 text-sm font-bold">
        مواضيع تحتاج مراجعة
      </h3>
      <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
        {data.slice(0, 5).map((topic) => (
          <li key={`${topic.lesson_id}-${topic.topic}`} className="flex flex-col">
            <button
              type="button"
              disabled={askBlocked !== null}
              title={askBlocked ?? "اشرحه لي في المحادثة"}
              onClick={() => onAsk(topic)}
              className="flex min-h-11 w-full cursor-pointer flex-col rounded-ctl border-0 bg-transparent px-3 py-2 text-start font-[inherit] text-fg enabled:hover:bg-(--fill-soft) disabled:cursor-default"
            >
              <span className="flex w-full items-baseline justify-between gap-2 text-sm font-medium">
                <BidiText text={topic.topic} className="min-w-0" />
                <span className="shrink-0 text-xs text-fg-muted tabular-nums">{formatNumber(topic.score_percent)}%</span>
              </span>
              <span className="text-xs leading-5 text-fg-muted">
                <BidiText text={topic.lesson_name} />
                {citedAt(topic.start_s) ? (
                  <>
                    {" عند "}
                    <bdi dir="ltr" className="tabular-nums">
                      {citedAt(topic.start_s)}
                    </bdi>
                  </>
                ) : null}
              </span>
              <span className="text-[13px] leading-5 font-semibold underline underline-offset-4">اشرحه لي</span>
            </button>
            <button
              type="button"
              onClick={() => dismiss.mutate(topic.topic)}
              aria-label={`أعرف هذا الموضوع الآن: ${topic.topic}`}
              className="min-h-9 w-fit cursor-pointer rounded-ctl border-0 bg-transparent px-3 text-start font-[inherit] text-[13px] text-fg-muted hover:bg-(--fill-soft) hover:text-fg"
            >
              أعرفه الآن
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
