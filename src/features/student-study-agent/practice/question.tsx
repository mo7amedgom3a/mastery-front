import { Check, MessageCircleQuestion, X } from "lucide-react";

import { BidiText } from "@/components/content/bidi";
import { Button } from "@/components/ui/button";
import type { StudyAttempt, StudyAttemptQuestion, StudyCitation, StudyQuestionResult } from "@/lib/api/study";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

import { SourceChips } from "../components/source-chips";

export const MAX_RESPONSE = 1500;

/** Asks the chat about something, from the lessons it came from. */
export type Ask = { send: (question: string, sources: readonly StudyCitation[]) => void; blocked: string | null };

export type Verdict = "right" | "partly" | "wrong" | "ungraded";
export const verdictOf = ({ correct, score }: StudyQuestionResult): Verdict => (correct === null ? "ungraded" : correct ? "right" : (score ?? 0) > 0 ? "partly" : "wrong");
const VERDICTS: Record<Verdict, { label: string; className: string }> = {
  right: { label: "إجابة صحيحة", className: "ma-tag--green" },
  partly: { label: "إجابة ناقصة", className: "ma-tag--yellow" },
  wrong: { label: "إجابة غير صحيحة", className: "ma-tag--pink" },
  ungraded: { label: "لم تُصحّح", className: "ma-tag--soft" },
};

const optionsOf = (question: StudyAttemptQuestion, english: boolean) =>
  question.type === "true_false"
    ? [
        { id: "true", text: english ? "True" : "صحيح" },
        { id: "false", text: english ? "False" : "خطأ" },
      ]
    : question.options;

/** The ways to answer one question, and once it is graded, what was right and why. */
export function QuestionBody({
  attempt,
  question,
  headingId,
  value,
  locked = false,
  onPick,
  onType,
  onBlur,
  ask,
}: {
  attempt: StudyAttempt;
  question: StudyAttemptQuestion;
  headingId: string;
  value: string;
  /** Its answer is on its way, or can no longer change. */
  locked?: boolean;
  onPick?: (value: string) => void;
  onType?: (value: string) => void;
  onBlur?: () => void;
  ask: Ask;
}) {
  const { result } = question;
  const fixed = locked || Boolean(result) || !onPick;
  return (
    <>
      {question.type === "short_answer" ? (
        result || !onType ? (
          <div className="flex flex-col gap-1 rounded-ctl border border-line p-3">
            <p className="m-0 text-xs text-fg-muted">إجابتك</p>
            <p className="m-0 text-sm leading-7 break-words whitespace-pre-wrap">{value ? <BidiText text={value} /> : "لم تُجب عن هذا السؤال."}</p>
          </div>
        ) : (
          <div className="ma-field">
            <label htmlFor={`${headingId}-answer`} className="ma-label">
              إجابتك
            </label>
            <textarea
              id={`${headingId}-answer`}
              dir="auto"
              rows={4}
              value={value}
              readOnly={locked}
              maxLength={MAX_RESPONSE}
              aria-describedby={headingId}
              onChange={(event) => onType(event.target.value)}
              onBlur={onBlur}
              placeholder="اكتب إجابتك بجملة أو جملتين"
              className="ma-input text-base md:text-sm"
            />
          </div>
        )
      ) : (
        <div role="group" aria-labelledby={headingId} className="flex flex-col gap-2">
          {optionsOf(question, attempt.language === "en").map((option) => {
            const picked = value === option.id;
            const right = result?.answer === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={picked}
                // Not `disabled`: the pressed option keeps the keyboard focus.
                aria-disabled={fixed || undefined}
                onClick={() => {
                  if (!fixed && !picked) onPick(option.id);
                }}
                className={cn(
                  "flex min-h-12 w-full items-center justify-between gap-3 rounded-ctl border bg-transparent px-4 py-3 text-start font-[inherit] text-sm leading-6 text-fg",
                  fixed ? "cursor-default" : "cursor-pointer hover:border-fg",
                  result && right ? "border-2 border-success" : result && picked ? "border-2 border-danger" : picked ? "border-2 border-accent bg-(--fill-soft) font-semibold" : "border-line",
                )}
              >
                <BidiText text={option.text} className="min-w-0 flex-1" />
                {result && right ? (
                  <span className="flex shrink-0 items-center gap-1 text-xs font-semibold">
                    <Check aria-hidden="true" className="size-4" />
                    {picked ? "إجابتك صحيحة" : "الإجابة الصحيحة"}
                  </span>
                ) : result && picked ? (
                  <span className="flex shrink-0 items-center gap-1 text-xs font-semibold">
                    <X aria-hidden="true" className="size-4" />
                    إجابتك
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
      {result ? <Result attempt={attempt} question={question} result={result} answered={value !== ""} ask={ask} /> : null}
    </>
  );
}

function Result({ attempt, question, result, answered, ask }: { attempt: StudyAttempt; question: StudyAttemptQuestion; result: StudyQuestionResult; answered: boolean; ask: Ask }) {
  const verdict = verdictOf(result);
  const citations = attempt.citations.filter((citation) => result.sources.includes(citation.number));
  const stated = result.points.length - result.missing.length;
  return (
    <div className="flex flex-col gap-3 rounded-ctl bg-(--fill-soft) p-4">
      <span className={cn("ma-tag self-start", answered ? VERDICTS[verdict].className : "ma-tag--soft")}>{answered ? VERDICTS[verdict].label : "بلا إجابة"}</span>
      {verdict === "ungraded" ? <p className="m-0 text-sm leading-7">تعذّر تصحيح هذا السؤال، لذلك لم يُحسب في نتيجتك.</p> : null}
      {question.type === "short_answer" ? (
        <>
          {result.points.length > 0 && verdict !== "ungraded" ? (
            <div className="flex flex-col gap-1">
              <p className="m-0 text-sm font-semibold">
                ذكرت {formatNumber(stated)} من {formatNumber(result.points.length)} من النقاط المطلوبة
              </p>
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {result.points.map((point, index) => {
                  const missed = result.missing.includes(index);
                  const Icon = missed ? X : Check;
                  return (
                    <li key={point} className="flex items-start gap-2 text-sm leading-7">
                      <Icon aria-hidden="true" className={cn("mt-1.5 size-4 shrink-0", missed && "text-danger")} />
                      <span>
                        <span className="sr-only">{missed ? "لم تذكرها: " : "ذكرتها: "}</span>
                        <BidiText text={point} />
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
          <div>
            <p className="m-0 text-sm font-semibold">إجابة نموذجية</p>
            <p className="m-0 text-sm leading-7">
              <BidiText text={result.answer} />
            </p>
          </div>
        </>
      ) : null}
      <p className="m-0 text-sm leading-7">
        <BidiText text={result.explanation} />
      </p>
      <SourceChips citations={citations} label="مصادر الإجابة" />
      {verdict === "right" ? null : (
        <div className="flex flex-col items-start gap-1">
          <Button
            size="sm"
            variant="soft"
            disabled={ask.blocked !== null}
            onClick={() => ask.send(attempt.language === "en" ? `Explain this to me: "${question.text}"` : `اشرح لي إجابة هذا السؤال: «${question.text}»`, citations)}
            className="min-h-11 gap-2"
          >
            <MessageCircleQuestion aria-hidden="true" className="size-4" />
            اشرحها لي في المحادثة
          </Button>
          {ask.blocked ? <p className="m-0 text-xs leading-5 text-fg-muted">{ask.blocked}</p> : null}
        </div>
      )}
    </div>
  );
}
