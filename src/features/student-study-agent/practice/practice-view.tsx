"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronLeft, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { BidiText } from "@/components/content/bidi";
import { Button } from "@/components/ui/button";
import { ProgressTrack } from "@/features/student-dashboard/components/progress-track";
import { startStudyAttempt, studyErrorCode, studyKeys, type StudyArtifactDetail, type StudyAttempt, type StudyAttemptSummary } from "@/lib/api/study";
import { cn } from "@/lib/cn";
import { formatCount, formatDateTime, formatNumber } from "@/lib/format";

import { artifactKindLabel, attemptErrorText, MINUTE_FORMS, QUESTION_FORMS } from "../model/copy";
import { Switch } from "../components/switch";
import { useAttempt } from "../model/use-attempt";
import { useInstantCheck } from "../model/use-instant-check";
import { Frame } from "./frame";
import { QuestionBody, verdictOf, type Ask } from "./question";
import { Timer } from "./timer";

type Props = { item: StudyArtifactDetail; onClose: () => void; ask: Ask };

/** A quiz or an exam: what it is, then the questions, then the result. An open attempt continues where it stopped. */
export default function PracticeView({ item, onClose, ask }: Props) {
  const queryClient = useQueryClient();
  const [attemptId, setAttemptId] = useState<string | null>(() => item.attempts.find((attempt) => attempt.status !== "graded")?.attempt_id ?? null);
  const start = useMutation({
    mutationFn: () => startStudyAttempt(item.artifact_id),
    onSuccess: (attempt) => {
      queryClient.setQueryData(studyKeys.attempt(attempt.attempt_id), attempt);
      setAttemptId(attempt.attempt_id);
      void queryClient.invalidateQueries({ queryKey: studyKeys.artifact(item.artifact_id) });
    },
  });
  const common = {
    starting: start.isPending,
    startError: start.isError ? attemptErrorText(studyErrorCode(start.error)) : null,
    onStart: () => start.mutate(),
  };
  return attemptId ? (
    <AttemptView key={attemptId} item={item} attemptId={attemptId} onClose={onClose} onHistory={() => setAttemptId(null)} ask={ask} {...common} />
  ) : (
    <Intro item={item} onClose={onClose} onOpen={setAttemptId} {...common} />
  );
}

type Start = { starting: boolean; startError: string | null; onStart: () => void };

function Intro({ item, onClose, onOpen, starting, startError, onStart }: Start & { item: StudyArtifactDetail; onClose: () => void; onOpen: (attemptId: string) => void }) {
  const exam = item.kind === "exam";
  const [instant, setInstant] = useInstantCheck();
  return (
    <Frame title={item.title} kind={artifactKindLabel(item.kind)} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p className="m-0 text-xl leading-8 font-bold">
          {formatCount(item.questions.length, QUESTION_FORMS)}
          {item.minutes ? ` في ${formatCount(item.minutes, MINUTE_FORMS)}` : ""}
        </p>
        <ul className="m-0 flex list-disc flex-col gap-1 ps-5 text-sm leading-7">
          {exam ? (
            <>
              <li>يبدأ الوقت عند الضغط على «ابدأ الامتحان»، ولا يتوقف إذا غادرت الصفحة.</li>
              <li>تُحفظ إجاباتك تلقائيًا، ويمكنك تغييرها حتى تسلّم.</li>
              <li>تظهر النتيجة والإجابات الصحيحة بعد التسليم.</li>
            </>
          ) : (
            <>
              <li>{instant ? "ترى الإجابة الصحيحة وسببها بعد كل سؤال." : "ترى الإجابات الصحيحة وأسبابها مع النتيجة."}</li>
              <li>لا يوجد وقت محدد، ويمكنك المتابعة لاحقًا من حيث توقفت.</li>
            </>
          )}
          <li>للتدريب فقط: لا يؤثر في تقدّمك أو شهادتك.</li>
        </ul>
      </div>
      {exam ? null : (
        <div className="max-w-sm">
          <Switch label="تصحيح فوري بعد كل سؤال" checked={instant} onChange={setInstant} />
        </div>
      )}
      <div className="flex flex-col items-start gap-2">
        <Button onClick={onStart} disabled={starting}>
          {starting ? "يبدأ…" : `${item.attempts.length > 0 ? "ابدأ محاولة جديدة" : exam ? "ابدأ الامتحان" : "ابدأ الاختبار"}`}
        </Button>
        {startError ? (
          <p role="alert" className="m-0 text-sm leading-6 text-danger">
            {startError}
          </p>
        ) : null}
      </div>
      {item.attempts.length > 0 ? (
        <section aria-labelledby="study-attempts-title" className="flex flex-col gap-2">
          <h3 id="study-attempts-title" className="m-0 text-sm font-bold">
            محاولاتك
          </h3>
          <ul className="m-0 flex list-none flex-col p-0">
            {item.attempts.map((attempt) => (
              <li key={attempt.attempt_id} className="border-t border-line">
                <button
                  type="button"
                  onClick={() => onOpen(attempt.attempt_id)}
                  className="flex min-h-12 w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-2 py-2 text-start font-[inherit] text-sm text-fg hover:bg-(--fill-soft)"
                >
                  <span className="min-w-0 flex-1">{formatDateTime(attempt.started_at)}</span>
                  <span className="font-semibold tabular-nums">{attemptState(attempt)}</span>
                  <ChevronLeft aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Frame>
  );
}

const attemptState = ({ status, score_percent: score }: StudyAttemptSummary) =>
  status === "active" ? "لم تكتمل" : status === "submitted" ? "قيد التصحيح" : typeof score !== "number" ? "بلا نتيجة" : `${formatNumber(score)}%`;

function AttemptView({ item, attemptId, onClose, onHistory, ask, ...start }: Start & { item: StudyArtifactDetail; attemptId: string; onClose: () => void; onHistory: () => void; ask: Ask }) {
  const taking = useAttempt(attemptId, item.artifact_id);
  const { attempt } = taking;
  if (attempt?.status === "active") return <Taking taking={taking} attempt={attempt} onClose={onClose} ask={ask} />;
  if (attempt?.status === "graded") return <Results attempt={attempt} onClose={onClose} onHistory={onHistory} ask={ask} {...start} />;
  return (
    <Frame title={item.title} kind={artifactKindLabel(item.kind)} onClose={onClose}>
      {taking.loadError ? (
        <>
          <p role="alert" className="m-0 text-sm leading-7">
            {taking.loadError}
          </p>
          <div className="flex gap-2">
            <Button variant="soft" size="sm" onClick={() => void taking.reload()}>
              حاول مجددًا
            </Button>
            <Button variant="ghost" size="sm" onClick={onHistory}>
              كل المحاولات
            </Button>
          </div>
        </>
      ) : (
        <div role="status" className="flex flex-col items-center gap-2 py-10 text-center text-sm leading-7 text-fg-muted">
          <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
          {attempt ? (
            <>
              <p className="m-0 font-semibold text-fg">يصحّح إجاباتك…</p>
              <p className="m-0">سُلّمت إجاباتك. يمكنك مغادرة الصفحة والعودة إلى النتيجة لاحقًا.</p>
            </>
          ) : (
            <p className="m-0">يفتح الأسئلة…</p>
          )}
        </div>
      )}
    </Frame>
  );
}

function Taking({ taking, attempt, onClose, ask }: { taking: ReturnType<typeof useAttempt>; attempt: StudyAttempt; onClose: () => void; ask: Ask }) {
  const { questions } = attempt;
  const exam = attempt.kind === "exam";
  const [instant] = useInstantCheck();
  const isAnswered = (question: StudyAttempt["questions"][number]) => (exam ? taking.valueOf(question.id).trim() !== "" : question.result !== null);
  const [index, setIndex] = useState(() => {
    const open = questions.findIndex((question) => (exam ? !question.response : !question.result));
    return open === -1 ? questions.length - 1 : open;
  });
  const [finishing, setFinishing] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const confirm = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (!moved.current) return;
    body.current?.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [index]);
  useEffect(() => {
    if (finishing) confirm.current?.focus();
  }, [finishing]);

  const question = questions[index];
  const value = taking.valueOf(question.id);
  const last = index === questions.length - 1;
  const answered = questions.filter(isAnswered).length;
  const left = questions.length - answered;
  const checking = taking.sending === question.id;
  const error = taking.errors[question.id];
  const headingId = `study-question-${question.id}`;

  const go = (next: number) => {
    moved.current = true;
    setFinishing(false);
    setIndex(next);
  };
  const finish = () => {
    if (exam || left > 0) setFinishing(true);
    else taking.submit();
  };
  // With the correction left to the end, a graded answer shows only as saved.
  const hidden = !exam && !instant && question.result !== null;
  const verdict = question.result && !hidden ? verdictOf(question.result) : null;

  return (
    <Frame
      title={attempt.title}
      kind={artifactKindLabel(attempt.kind)}
      bodyRef={body}
      onClose={onClose}
      aside={typeof attempt.remaining_seconds !== "number" ? null : <Timer endsAt={taking.loadedAt + attempt.remaining_seconds * 1000} onEnd={taking.submit} />}
      footer={
        finishing ? (
          <div ref={confirm} tabIndex={-1} role="group" aria-labelledby="study-finish-title" className="mx-auto flex w-full max-w-2xl flex-col gap-3 outline-none">
            <p id="study-finish-title" className="m-0 text-sm leading-6">
              {left > 0 ? `بقي ${formatCount(left, QUESTION_FORMS)} بلا إجابة، وتُحسب غير صحيحة. ` : "أجبت عن كل الأسئلة. "}
              {exam ? "لا يمكن تغيير الإجابات بعد التسليم." : ""}
            </p>
            {taking.submitError ? (
              <p role="alert" className="m-0 text-sm leading-6 text-danger">
                {taking.submitError}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button onClick={taking.submit} disabled={taking.submitting}>
                {taking.submitting ? "يسلّم…" : exam ? "سلّم الامتحان" : "أنهِ الاختبار"}
              </Button>
              <Button variant="ghost" onClick={() => setFinishing(false)} disabled={taking.submitting}>
                أكمل الأسئلة
              </Button>
            </div>
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-2">
            <Button variant="ghost" onClick={() => go(index - 1)} disabled={index === 0}>
              السابق
            </Button>
            {taking.submitError ? (
              <p role="alert" className="m-0 text-xs leading-5 text-danger">
                {taking.submitError}
              </p>
            ) : null}
            {last ? (
              <Button onClick={finish} disabled={taking.submitting}>
                {taking.submitting ? "يسلّم…" : exam ? "سلّم الامتحان" : "اعرض النتيجة"}
              </Button>
            ) : (
              <Button variant={exam || question.result ? "primary" : "soft"} onClick={() => go(index + 1)}>
                {exam || question.result ? "التالي" : "تخطَّ"}
              </Button>
            )}
          </div>
        )
      }
    >
      <div className="flex flex-col gap-2">
        <ProgressTrack
          value={answered}
          max={questions.length}
          label={`سؤال ${formatNumber(index + 1)} من ${formatNumber(questions.length)}`}
          valueLabel={`أجبت عن ${formatNumber(answered)}`}
          ariaLabel="الأسئلة التي أجبت عنها"
        />
        <details className="group text-sm">
          <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-1 text-fg-muted hover:text-fg">
            كل الأسئلة
            <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open:rotate-180" />
          </summary>
          <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0 pt-1">
            {questions.map((entry, position) => {
              const done = isAnswered(entry);
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => go(position)}
                    aria-current={position === index ? "step" : undefined}
                    aria-label={`السؤال ${formatNumber(position + 1)}${done ? "، أجبت عنه" : ""}`}
                    className={cn(
                      "grid size-11 cursor-pointer place-items-center rounded-ctl border font-[inherit] text-sm tabular-nums",
                      done ? "border-transparent bg-fg text-surface" : "border-line bg-transparent text-fg hover:border-fg",
                      position === index && "outline-2 outline-offset-1 outline-accent",
                    )}
                  >
                    {formatNumber(position + 1)}
                  </button>
                </li>
              );
            })}
          </ol>
          {exam && !last ? (
            <Button size="sm" variant="soft" className="mt-3 min-h-11" onClick={finish}>
              سلّم الامتحان الآن
            </Button>
          ) : null}
        </details>
      </div>

      <h3 ref={heading} id={headingId} tabIndex={-1} className="m-0 text-lg leading-8 font-bold outline-none">
        <BidiText text={question.text} className="block text-start" />
      </h3>
      <QuestionBody
        key={question.id}
        attempt={attempt}
        question={hidden ? { ...question, result: null } : question}
        headingId={headingId}
        value={value}
        locked={taking.submitting || hidden || (!exam && checking)}
        onPick={(next) => taking.pick(question.id, next)}
        onType={(next) => taking.type(question.id, next)}
        onBlur={exam ? () => taking.save(question.id) : undefined}
        ask={ask}
      />
      {!exam && question.type === "short_answer" && !question.result ? (
        <Button className="self-start" disabled={checking || !value.trim()} onClick={() => taking.save(question.id)}>
          {instant ? (checking ? "يصحّح إجابتك…" : "تحقّق من إجابتي") : checking ? "يحفظ…" : "احفظ إجابتي"}
        </Button>
      ) : null}
      {error ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm leading-6 text-danger">
          <p className="m-0">{exam ? `لم تُحفظ هذه الإجابة. ${error}` : error}</p>
          {question.type === "short_answer" && !exam ? null : (
            <Button size="sm" variant="soft" className="min-h-11" onClick={() => taking.pick(question.id, value)}>
              أعد الإرسال
            </Button>
          )}
        </div>
      ) : null}
      <p aria-live="polite" className={exam || hidden ? "m-0 text-[13px] leading-5 text-fg-muted" : "sr-only"}>
        {hidden ? "حُفظت إجابتك. يظهر التصحيح مع النتيجة." : exam ? (taking.saving ? "يحفظ…" : error || answered === 0 ? "" : "حُفظت إجاباتك") : verdict ? { right: "إجابة صحيحة.", partly: "إجابة ناقصة.", wrong: "إجابة غير صحيحة.", ungraded: "لم تُصحّح الإجابة." }[verdict] : ""}
      </p>
    </Frame>
  );
}

function Results({ attempt, onClose, onHistory, ask, starting, startError, onStart }: Start & { attempt: StudyAttempt; onClose: () => void; onHistory: () => void; ask: Ask }) {
  const [onlyWrong, setOnlyWrong] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  const { questions, score_percent: score } = attempt;
  const right = questions.filter((question) => question.result?.correct).length;
  const numbered = questions.map((question, index) => ({ question, number: index + 1 }));
  const shown = onlyWrong ? numbered.filter(({ question }) => question.result?.correct === false) : numbered;
  const topics = [...attempt.topics].sort((a, b) => (a.score_percent ?? 101) - (b.score_percent ?? 101));
  const hasWrong = questions.some((question) => question.result?.correct === false);
  return (
    <Frame title={attempt.title} kind={artifactKindLabel(attempt.kind)} onClose={onClose}>
      <div className="flex flex-col gap-1">
        <h3 ref={title} tabIndex={-1} className="m-0 text-sm font-bold outline-none">
          نتيجتك
        </h3>
        <p className="m-0 text-5xl leading-tight font-bold tabular-nums">{typeof score !== "number" ? "—" : `${formatNumber(score)}%`}</p>
        <p className="m-0 text-sm leading-7 text-fg-muted">
          {typeof score !== "number" ? "تعذّر تصحيح هذه المحاولة." : `الإجابات الصحيحة: ${formatNumber(right)} من ${formatNumber(questions.length)}`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={onStart} disabled={starting}>
          {starting ? "يبدأ…" : "محاولة جديدة"}
        </Button>
        <Button variant="ghost" onClick={onHistory}>
          كل المحاولات
        </Button>
        {startError ? (
          <p role="alert" className="m-0 w-full text-sm leading-6 text-danger">
            {startError}
          </p>
        ) : null}
      </div>
      {topics.length > 1 ? (
        <section aria-labelledby="study-topics-title" className="flex flex-col gap-3">
          <h3 id="study-topics-title" className="m-0 text-base font-bold">
            نتيجتك في كل موضوع
          </h3>
          {topics.map((topic) => (
            <ProgressTrack
              key={topic.topic}
              value={topic.score_percent ?? 0}
              label={<BidiText text={topic.topic} />}
              valueLabel={topic.score_percent === null ? "لم يُصحّح" : `${formatNumber(topic.score_percent)}%`}
              ariaLabel={topic.topic}
            />
          ))}
        </section>
      ) : null}
      <section aria-labelledby="study-review-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="study-review-title" className="m-0 text-base font-bold">
            مراجعة الأسئلة
          </h3>
          {hasWrong && right > 0 ? (
            <Button size="sm" variant="soft" className="min-h-11" aria-pressed={onlyWrong} onClick={() => setOnlyWrong(!onlyWrong)}>
              {onlyWrong ? "اعرض كل الأسئلة" : "اعرض أخطائي فقط"}
            </Button>
          ) : null}
        </div>
        <ol className="m-0 flex list-none flex-col gap-6 p-0">
          {shown.map(({ question, number }) => (
            <li key={question.id} className="flex flex-col gap-3 border-t border-line pt-4">
              <h4 id={`study-review-${question.id}`} className="m-0 text-base leading-7 font-bold">
                <span className="text-fg-muted tabular-nums">{formatNumber(number)}. </span>
                <BidiText text={question.text} />
              </h4>
              <QuestionBody attempt={attempt} question={question} headingId={`study-review-${question.id}`} value={question.response ?? ""} ask={ask} />
            </li>
          ))}
        </ol>
      </section>
    </Frame>
  );
}
