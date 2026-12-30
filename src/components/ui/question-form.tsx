"use client";

import { SendHorizontal, Sparkles } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";

import { BidiText } from "@/components/content/bidi";
import { cn } from "@/lib/cn";

export type FormQuestion = {
  slot: string;
  question: string;
  options: { label: string; recommended?: boolean; reason?: string | null }[];
  /** Several options may be picked. */
  multiple?: boolean;
};

/** One answered question; no values: the visitor left it out. */
export type FormAnswer = { slot: string; values: string[] };

type Picked = { labels: string[]; other: boolean; text: string };

const NOTHING: Picked = { labels: [], other: false, text: "" };
const MAX_OWN_ANSWER = 200;

const values = ({ labels, other, text }: Picked) => (other && text.trim() ? [...labels, text.trim()] : labels);

/** The answers as the visitor's message: one line a question, in the words it was asked with. */
export function answersText(questions: readonly FormQuestion[], answers: readonly FormAnswer[]): string {
  const given = new Map(answers.map((answer) => [answer.slot, answer.values]));
  return questions.map(({ slot, question }) => `${question} ${given.get(slot)?.join("، ") || "بدون إجابة"}`).join("\n");
}

/**
 * Everything an assistant needs to know, asked at once: pick an option (one may be recommended, with its reason),
 * write another answer, or leave a question out, then send all of it in one go.
 */
export function QuestionForm({
  questions,
  busy,
  onSubmit,
  children,
  className,
}: {
  questions: readonly FormQuestion[];
  busy: boolean;
  onSubmit: (answers: FormAnswer[]) => void;
  /** Other actions beside the submit button. */
  children?: ReactNode;
  className?: string;
}) {
  const id = useId();
  const [picked, setPicked] = useState<Record<string, Picked>>({});
  const answers = questions.map(({ slot }) => ({ slot, values: values(picked[slot] ?? NOTHING) }));
  const answered = answers.filter((answer) => answer.values.length).length;

  const update = (slot: string, change: (current: Picked) => Picked) =>
    setPicked((all) => ({ ...all, [slot]: change(all[slot] ?? NOTHING) }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!busy && answered) onSubmit(answers);
  };

  return (
    <form onSubmit={submit} aria-label="أسئلة لتحديد احتياجك" className={cn("flex flex-col gap-5 rounded-panel border border-line bg-surface p-3.5", className)}>
      {questions.map(({ slot, question, options, multiple }, index) => {
        const current = picked[slot] ?? NOTHING;
        const advised = options.find((option) => option.recommended);
        const type = multiple ? "checkbox" : "radio";
        const name = `${id}-${slot}`;
        return (
          <fieldset key={slot} disabled={busy} className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
            <legend className="mb-2 p-0 text-sm leading-7 font-bold">
              {index + 1}. <BidiText text={question} />
              {multiple ? <span className="font-normal text-fg-muted"> (يمكنك اختيار أكثر من إجابة)</span> : null}
            </legend>
            <div className="flex flex-wrap gap-2">
              {options.map(({ label, recommended }) => (
                <Choice
                  key={label}
                  type={type}
                  name={name}
                  checked={current.labels.includes(label)}
                  onChange={(checked) =>
                    update(slot, (now) =>
                      multiple
                        ? { ...now, labels: checked ? [...now.labels, label] : now.labels.filter((item) => item !== label) }
                        : { ...now, labels: [label], other: false },
                    )
                  }
                >
                  <BidiText text={label} />
                  {recommended ? <span className="rounded-full bg-accent px-2 text-xs leading-5 font-bold text-on-accent">موصى به</span> : null}
                </Choice>
              ))}
              <Choice
                type={type}
                name={name}
                checked={current.other}
                onChange={(checked) => update(slot, (now) => ({ ...now, other: checked, labels: multiple ? now.labels : [] }))}
              >
                إجابة أخرى
              </Choice>
              {current.labels.length || current.other ? (
                <button
                  type="button"
                  onClick={() => update(slot, () => NOTHING)}
                  className="min-h-11 cursor-pointer border-0 bg-transparent px-2 font-[inherit] text-xs text-fg-muted underline underline-offset-4 hover:text-fg"
                >
                  امسح الإجابة
                </button>
              ) : null}
            </div>
            {advised?.reason ? (
              <p className="m-0 flex items-start gap-1.5 text-xs leading-6 text-fg-muted">
                <Sparkles className="mt-1 size-3.5 shrink-0" aria-hidden />
                <span>
                  <BidiText text={advised.label} />: <BidiText text={advised.reason} />
                </span>
              </p>
            ) : null}
            {current.other ? (
              <input
                autoFocus
                type="text"
                dir="auto"
                value={current.text}
                maxLength={MAX_OWN_ANSWER}
                onChange={(event) => update(slot, (now) => ({ ...now, text: event.target.value }))}
                aria-label={`إجابتك: ${question}`}
                placeholder="اكتب إجابتك"
                className="ma-input"
              />
            ) : null}
          </fieldset>
        );
      })}
      <div className="flex flex-col gap-2 border-t border-line pt-3">
        <p className="m-0 text-xs leading-6 text-fg-muted" role="status">
          أجبت عن {answered} من {questions.length}. يمكنك ترك أي سؤال دون إجابة.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy || !answered} className="ma-btn ma-btn--primary ma-btn--sm min-h-11 gap-1.5">
            <SendHorizontal className="size-3.5 rtl:-scale-x-100" aria-hidden />
            أرسل الإجابات
          </button>
          {children}
        </div>
      </div>
    </form>
  );
}

function Choice({ type, name, checked, onChange, children }: {
  type: "radio" | "checkbox";
  name: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        "relative inline-flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-(--radius-control) border px-3 py-2 text-sm leading-6 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus) has-disabled:cursor-default has-disabled:opacity-60",
        checked ? "border-accent bg-accent/10 font-bold" : "border-line hover:border-line-strong",
      )}
    >
      <input type={type} name={name} checked={checked} onChange={(event) => onChange(event.target.checked)} className="absolute inset-0 m-0 size-full cursor-pointer opacity-0" />
      {children}
    </label>
  );
}
