"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, LoaderCircle, Send, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/client";
import { clearLearningPathSchedule, learningPathKeys, saveLearningPathSchedule, type LearningPath, type LearningPathEditOp } from "@/lib/api/learning-paths";
import { formatCalendarDate, formatNumber } from "@/lib/format";

import { streamPlannerTurn, type PlannerEvent, type PlannerReply } from "../../model/stream";
import { PlannerCost, PlannerPointsUsedUp, plannerErrorText, usePlannerPoints } from "../planner-points";
import { minutesText, slotsSummary } from "../detail/schedule-card";
import { ChangeList } from "./change-list";

const MAX_MESSAGE = 1500;
const STARTERS = [
  "أضف دورة بين الدورة ١ و٢ في المرحلة ١",
  "استبدل أغلى دورة بدورة أرخص",
  "أضف استشارة مع خبير في المرحلة ٢",
  "جدول المسار في تقويمي: الأحد والثلاثاء ٨ مساءً",
];

type Preview = Extract<PlannerReply, { kind: "edit" }>;

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

/**
 * Ask the planner for a precise change («أضف دورة بين ١ و٢»). Its answer is a preview of the changes and
 * the new total; nothing is saved until the student applies it (the same edits the builder makes).
 */
export function AiEditBox({ path, busy, onApply }: { path: LearningPath; busy: boolean; onApply: (ops: LearningPathEditOp[]) => void }) {
  const [sessionId] = useState(newId);
  const [text, setText] = useState("");
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const plannerPoints = usePlannerPoints();
  const queryClient = useQueryClient();
  // The calendar part of a preview: kept on this suggestion or draft, on the calendar when the path starts.
  const calendar = useMutation({
    mutationFn: (reply: Preview) =>
      reply.schedule ? saveLearningPathSchedule(path.path_id, reply.schedule) : clearLearningPathSchedule(path.path_id),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: learningPathKeys.all }),
    onError: () => setMessage({ text: "تعذّر حفظ أوقات التعلّم؛ اخترها من «أوقات التعلّم في التقويم».", error: true }),
  });

  useEffect(() => () => abort.current?.abort(), []);

  const onEvent = (event: PlannerEvent) => {
    if (event.type === "tool_call") setSteps((items) => (items.includes(event.label) ? items : [...items, event.label]));
    else if (event.type === "final") {
      const { reply } = event;
      if (reply.kind === "edit") setPreview(reply);
      else if (reply.kind === "ask") setMessage({ text: reply.question });
      else if (reply.kind === "message" || reply.kind === "unavailable") setMessage({ text: reply.text, error: reply.kind === "unavailable" });
    } else if (event.type === "error") {
      setMessage({ text: plannerErrorText(event, "تعذّر تجهيز التعديل الآن. حاول مجددًا."), error: true });
    }
  };

  const send = async (raw: string) => {
    const value = raw.trim().slice(0, MAX_MESSAGE);
    if (!value || running || plannerPoints.blocked) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setRunning(true);
    setSteps([]);
    setPreview(null);
    setMessage(null);
    try {
      await streamPlannerTurn({ message: value, sessionId, mode: "edit", locale: "ar", pathId: path.path_id }, onEvent, controller.signal);
    } catch (error) {
      if (controller.signal.aborted) return;
      const limited = error instanceof ApiError && error.status === 429;
      setMessage({ text: limited ? "طلبات كثيرة في وقت قصير. انتظر قليلًا ثم حاول." : "تعذّر الاتصال بالمساعد. حاول مجددًا.", error: true });
    } finally {
      if (!controller.signal.aborted) {
        setRunning(false);
        plannerPoints.refresh();
      }
    }
  };

  return (
    <section aria-labelledby="lp-ai-edit" className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4">
      <h2 id="lp-ai-edit" className="m-0 flex items-center gap-2 text-base font-bold">
        <Sparkles aria-hidden="true" className="size-4 fill-none text-accent" />
        عدّل بمساعدة الذكاء الاصطناعي
      </h2>
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void send(text);
        }}
      >
        <label className="sr-only" htmlFor="lp-ai-edit-input">
          ماذا تريد أن تغيّر؟
        </label>
        <input
          id="lp-ai-edit-input"
          value={text}
          maxLength={MAX_MESSAGE}
          onChange={(event) => setText(event.target.value)}
          placeholder="مثال: أضف دورة بين الدورة ١ و٢ في المرحلة ١"
          className="min-w-0 flex-1 rounded-ctl border border-line bg-surface px-3 py-2.5 outline-none focus:border-accent"
          disabled={plannerPoints.blocked}
        />
        <Button type="submit" size="sm" disabled={running || plannerPoints.blocked || !text.trim()} aria-label="أرسل">
          {running ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Send aria-hidden="true" className="size-4 fill-none rtl:-scale-x-100" />}
        </Button>
      </form>
      {plannerPoints.points ? (
        plannerPoints.blocked ? <PlannerPointsUsedUp points={plannerPoints.points} /> : <PlannerCost points={plannerPoints.points} />
      ) : null}
      {!running && !preview && !message && !plannerPoints.blocked ? (
        <div className="flex flex-wrap gap-2">
          {STARTERS.map((starter) => (
            <button
              key={starter}
              type="button"
              onClick={() => {
                setText(starter);
                void send(starter);
              }}
              className="cursor-pointer rounded-full border border-line px-3 py-1 text-xs text-fg-muted hover:border-accent hover:text-fg"
            >
              {starter}
            </button>
          ))}
        </div>
      ) : null}
      {running ? (
        <ul aria-live="polite" className="m-0 flex list-none flex-col gap-1 p-0 text-xs text-fg-muted">
          {(steps.length > 0 ? steps : ["نقرأ مسارك…"]).map((label) => (
            <li key={label} className="flex items-center gap-2">
              <LoaderCircle aria-hidden="true" className="size-3 animate-spin" />
              {label}
            </li>
          ))}
        </ul>
      ) : null}
      {message && !(message.error && plannerPoints.blocked) ? (
        <p role={message.error ? "alert" : "status"} className={message.error ? "m-0 text-sm text-coral" : "m-0 text-sm leading-6"}>
          {message.text}
        </p>
      ) : null}
      {preview ? (
        <div className="flex flex-col gap-3 rounded-panel border border-dashed border-accent/60 bg-accent/5 p-3">
          {preview.text ? <p className="m-0 text-sm leading-6">{preview.text}</p> : null}
          {preview.ops.length > 0 ? (
            <ChangeList changes={preview.changes} before={preview.before_total} after={preview.after_total} currency={path.currency_code} />
          ) : null}
          {preview.schedule ? (
            <div className="flex flex-col gap-1 text-sm">
              <span className="inline-flex items-center gap-1.5 font-bold">
                <CalendarClock aria-hidden="true" className="size-4 text-accent" />
                أوقات التعلّم الجديدة
              </span>
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                {slotsSummary(preview.schedule.slots).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              {preview.schedule_preview ? (
                <span className="text-xs text-fg-muted">
                  {formatNumber(preview.schedule_preview.sessions)} جلسة · {minutesText(preview.schedule_preview.weekly_minutes)} أسبوعيًا
                  {preview.schedule_preview.finish ? ` · ينتهي المسار ${formatCalendarDate(preview.schedule_preview.finish)}` : ""}
                </span>
              ) : null}
              <span className="text-xs text-fg-muted">تُضاف الجلسات إلى تقويمك عند بدء المسار.</span>
            </div>
          ) : preview.unschedule ? (
            <p className="m-0 flex items-center gap-1.5 text-sm">
              <CalendarClock aria-hidden="true" className="size-4 text-accent" />
              بدون جلسات مؤقتة في التقويم.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy || calendar.isPending || (preview.ops.length === 0 && !preview.schedule && !preview.unschedule)}
              onClick={() => {
                const ops = preview.ops;
                // The slots first: the step edit re-prices the path from what it reads, so it must see them.
                if (preview.schedule || preview.unschedule) calendar.mutate(preview, { onSettled: () => ops.length > 0 && onApply(ops) });
                else onApply(ops);
                setPreview(null);
                setText("");
              }}
            >
              طبّق التعديل
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPreview(null)}>
              تجاهل
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
