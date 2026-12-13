"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, ChevronLeft, CircleMinus, X, XCircle } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { lmsQueries, type LmsQuizAnswer, type LmsQuizAttempt } from "@/lib/api/lms";
import { cn } from "@/lib/cn";
import { formatDate, formatNumber } from "@/lib/format";

/**
 * Every finished attempt of one LMS quiz, newest first; picking one shows it question by question with the
 * learner's answer and whether it was right (the right answer itself stays hidden).
 */
export function QuizAttemptsDialog({ quizId, title, onClose }: { quizId: number; title: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [openAttempt, setOpenAttempt] = useState<number | null>(null);
  const attempts = useQuery(lmsQueries.quizAttempts({ lms_quiz_id: quizId }));

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      aria-labelledby={titleId}
      className="m-auto max-h-[calc(100svh-1rem)] w-[min(40rem,calc(100vw-1rem))] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-panel border border-line-strong bg-surface p-0 text-fg backdrop:bg-ink/70"
    >
      <div className="flex flex-col gap-5 p-5 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id={titleId} className="m-0 text-2xl leading-9 font-bold">
              {openAttempt === null ? "محاولاتك" : "تفاصيل المحاولة"}
            </h2>
            <p className="m-0 line-clamp-2 text-fg-muted">{title}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="ma-btn ma-btn--bare ma-btn--icon size-11 shrink-0">
            <X aria-hidden="true" className="size-5 fill-none" />
          </button>
        </div>

        {openAttempt !== null ? (
          <AttemptDetail attemptId={openAttempt} onBack={() => setOpenAttempt(null)} />
        ) : attempts.isPending ? (
          <div role="status" className="flex flex-col gap-3">
            <span className="sr-only">جارٍ تحميل المحاولات…</span>
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        ) : attempts.isError ? (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="m-0">تعذّر تحميل المحاولات.</p>
            <Button variant="soft" size="sm" onClick={() => void attempts.refetch()}>
              إعادة المحاولة
            </Button>
          </div>
        ) : attempts.data.items.length === 0 ? (
          <p role="status" className="m-0 text-fg-muted">
            لم تُنقل تفاصيل محاولات هذا الاختبار من منصة التعلّم بعد. تظهر هنا خلال ساعات من إنهاء الاختبار.
          </p>
        ) : (
          <ol aria-label="المحاولات" className="m-0 flex list-none flex-col gap-2 p-0">
            {attempts.data.items.map((attempt, index) => (
              <li key={attempt.lms_attempt_id}>
                <button
                  type="button"
                  onClick={() => setOpenAttempt(attempt.lms_attempt_id)}
                  className="flex min-h-11 w-full items-center justify-between gap-3 rounded-photo border border-line bg-surface p-3 text-start transition-colors hover:border-accent"
                >
                  <AttemptSummary attempt={attempt} label={`المحاولة ${formatNumber(attempts.data.items.length - index)}`} />
                  <ChevronLeft aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </dialog>
  );
}

function AttemptSummary({ attempt, label }: { attempt: LmsQuizAttempt; label: string }) {
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
      <span className="font-bold">{label}</span>
      <PassTag passed={attempt.passed} />
      <span dir="ltr" className="font-semibold tabular-nums">
        {attempt.score_percent === null ? "—" : `${formatNumber(attempt.score_percent)}%`}
      </span>
      {attempt.questions ? (
        <span className="text-sm text-fg-muted">
          {formatNumber(attempt.correct_answers ?? 0)} صحيحة من {formatNumber(attempt.questions)}
        </span>
      ) : null}
      {attempt.attempted_at ? <span className="text-sm text-fg-muted">{formatDate(attempt.attempted_at)}</span> : null}
    </span>
  );
}

function PassTag({ passed }: { passed: boolean | null }) {
  return (
    <span className={cn("ma-tag w-fit", passed === true ? "ma-tag--green" : passed === false ? "ma-tag--pink" : "ma-tag--yellow")}>
      {passed === true ? "ناجح" : passed === false ? "لم ينجح" : "النتيجة غير متاحة"}
    </span>
  );
}

function AttemptDetail({ attemptId, onBack }: { attemptId: number; onBack: () => void }) {
  const detail = useQuery(lmsQueries.quizAttempt(attemptId));

  return (
    <div className="flex flex-col gap-4">
      <Button variant="ghost" size="sm" className="self-start" onClick={onBack}>
        <ArrowRight aria-hidden="true" className="size-4" /> كل المحاولات
      </Button>
      {detail.isPending ? (
        <div role="status" className="flex flex-col gap-3">
          <span className="sr-only">جارٍ تحميل تفاصيل المحاولة…</span>
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : detail.isError ? (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="m-0">تعذّر تحميل تفاصيل المحاولة.</p>
          <Button variant="soft" size="sm" onClick={() => void detail.refetch()}>
            إعادة المحاولة
          </Button>
        </div>
      ) : (
        <>
          <div className="rounded-photo bg-surface-alt p-3">
            <AttemptSummary attempt={detail.data} label="النتيجة" />
          </div>
          {detail.data.answers.length === 0 ? (
            <p className="m-0 text-fg-muted">لا تتوفر إجابات هذه المحاولة.</p>
          ) : (
            <ol aria-label="الأسئلة" className="m-0 flex list-none flex-col gap-3 p-0">
              {detail.data.answers.map((answer, index) => (
                <li key={`${answer.lms_question_id}-${index}`}>
                  <AnswerRow answer={answer} number={index + 1} />
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  );
}

function AnswerRow({ answer, number }: { answer: LmsQuizAnswer; number: number }) {
  const skipped = answer.chosen === null || answer.chosen.trim() === "";
  const right = answer.is_correct === true;
  const Icon = skipped ? CircleMinus : right ? CheckCircle2 : XCircle;
  const verdict = skipped ? "لم تتم الإجابة" : right ? "إجابة صحيحة" : answer.is_correct === false ? "إجابة خاطئة" : "غير مصحّحة";

  return (
    <article className="flex flex-col gap-2 rounded-photo border border-line p-3">
      <div className="flex items-start gap-3">
        <Icon
          aria-hidden="true"
          className={cn("mt-1 size-5 shrink-0 fill-none", skipped ? "text-fg-muted" : right ? "text-green" : "text-pink")}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="m-0 font-semibold" dir="auto">
            <span className="text-fg-muted">{formatNumber(number)}. </span>
            {answer.question ?? `السؤال ${formatNumber(number)}`}
          </p>
          <p className="m-0 text-sm" dir="auto">
            <span className="text-fg-muted">إجابتك: </span>
            {skipped ? "لم تتم الإجابة" : answer.chosen}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className={cn("font-bold", skipped ? "text-fg-muted" : right ? "text-green" : "text-pink")}>{verdict}</span>
        {answer.max_score !== null ? (
          <span className="text-fg-muted tabular-nums">
            {formatNumber(answer.earned ?? 0)} من {formatNumber(answer.max_score)}
          </span>
        ) : null}
      </div>
    </article>
  );
}
