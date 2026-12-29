"use client";

import { ChevronLeft, NotebookPen, Trash2 } from "lucide-react";
import { useId, useState, type FormEvent } from "react";

import type { Route } from "next";

import { BidiText } from "@/components/content/bidi";
import { AppLink } from "@/components/ui/app-link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { studyErrorCode, type StudyAnswer, type StudyNote } from "@/lib/api/study";
import { cn } from "@/lib/cn";
import { formatCount } from "@/lib/format";

import { NOTE_FORMS, NOTE_KINDS, NOTE_MAX } from "../model/copy";
import { useMemory } from "../model/use-memory";
import { Frame } from "../practice/frame";
import { Switch } from "./switch";

const TITLE = "ما أعرفه عنك";

/** Opens the notes. Nothing on a backend older than this page. */
export function MemoryButton({ current, onOpen }: { current: boolean; onOpen: () => void }) {
  const { data } = useMemory().memory;
  if (!data) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={current ? "true" : undefined}
      className={cn("flex min-h-14 w-full shrink-0 cursor-pointer items-center gap-3 rounded-ctl border border-line p-3 text-start font-[inherit] text-fg hover:border-fg", current ? "bg-(--fill-soft)" : "bg-transparent")}
    >
      <NotebookPen aria-hidden="true" className="size-5 shrink-0 text-coral" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold">{TITLE}</span>
        <span className="block text-xs leading-5 text-fg-muted">{!data.enabled ? "متوقف" : data.notes.length > 0 ? formatCount(data.notes.length, NOTE_FORMS) : "لا ملاحظات بعد"}</span>
      </span>
      <ChevronLeft aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
    </button>
  );
}

/** Every note the agent keeps about the student, in place of the chat: read, add, delete, or turn it off. */
export function MemoryView({ onClose }: { onClose: () => void }) {
  const { memory, remove, clear, turn, add } = useMemory();
  const { data } = memory;
  const [asking, setAsking] = useState(false);
  const failed = remove.isError ? "تعذّر حذف الملاحظة. حاول مجددًا." : turn.isError ? "تعذّر حفظ التغيير. حاول مجددًا." : null;

  return (
    <Frame title={TITLE} kind="ملاحظات قصيرة تساعد ماستري الذكي على الشرح بما يناسبك" onClose={onClose}>
      {memory.isPending ? (
        <Skeleton className="h-60" />
      ) : !data ? (
        <div className="flex flex-col items-start gap-3">
          <p className="m-0 text-sm leading-6">تعذّر تحميل ملاحظاتك.</p>
          <Button onClick={() => void memory.refetch()} disabled={memory.isFetching}>
            حاول مجددًا
          </Button>
        </div>
      ) : (
        <>
          <Switch
            label="تذكّر ملاحظات عني"
            hint={data.enabled ? "يحفظ أهدافك وعملك ووقتك وما تفضّله وما تجده صعبًا، إذا ذكرتها في المحادثة." : "متوقف: لا يحفظ ماستري الذكي شيئًا جديدًا ولا يستخدم الملاحظات أدناه."}
            checked={data.enabled}
            onChange={(on) => turn.mutate(on)}
          />
          {failed ? (
            <p role="alert" className="m-0 text-sm text-danger">
              {failed}
            </p>
          ) : null}
          {data.notes.length === 0 ? (
            <p className="m-0 rounded-ctl bg-(--fill-soft) px-4 py-3 text-sm leading-6">
              {data.enabled ? "لا ملاحظات بعد. اذكر هدفك أو عملك أو طريقتك المفضّلة في المحادثة، أو أضف ملاحظة هنا." : "لا ملاحظات محفوظة."}
            </p>
          ) : (
            <div className={cn("flex flex-col gap-5", !data.enabled && "opacity-70")}>
              {NOTE_KINDS.map(({ value, title }) => (
                <NoteGroup key={value} title={title} notes={data.notes.filter((note) => note.kind === value)} onDelete={(id) => remove.mutate(id)} />
              ))}
            </div>
          )}
          {data.enabled ? (
            data.notes.length < data.limit ? (
              <AddNote add={add} />
            ) : (
              <p className="m-0 text-sm leading-6 text-fg-muted">وصلت إلى {formatCount(data.limit, NOTE_FORMS)}، وهو الحد الأقصى. احذف ملاحظة لتضيف غيرها.</p>
            )
          ) : null}
          <p className="m-0 border-t border-line pt-4 text-[13px] leading-6 text-fg-muted">
            {data.enabled ? "يراعي ماستري الذكي أيضًا «مواضيع تحتاج مراجعة» من نتائج تدريبك، وتجدها في الأدوات. " : null}لا تؤثر الملاحظات في درجاتك أو شهاداتك.
          </p>
          <p className="m-0 text-[13px] leading-6 text-fg-muted">
            يتشارك هذه الملاحظات ماستري الذكي والمستشار ومخطِّط المسار.{" "}
            <AppLink href={`${routes.studentInsights}#memory` as Route} className="font-semibold text-fg underline underline-offset-4">
              كل ما فهمناه عنك
            </AppLink>
          </p>
          {data.notes.length === 0 ? null : asking ? (
            <div className="flex flex-col gap-2 rounded-ctl bg-(--fill-soft) p-3 text-sm">
              <p className="m-0">حذف كل الملاحظات؟ لا يمكن استرجاعها.</p>
              {clear.isError ? (
                <p role="alert" className="m-0 text-danger">
                  تعذّر حذف الملاحظات.
                </p>
              ) : null}
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" disabled={clear.isPending} onClick={() => clear.mutate(undefined, { onSuccess: () => setAsking(false) })}>
                  حذف الكل
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
                  إلغاء
                </Button>
              </div>
            </div>
          ) : (
            <Button size="sm" variant="ghost" className="-ms-3 self-start" onClick={() => setAsking(true)}>
              حذف كل الملاحظات
            </Button>
          )}
        </>
      )}
    </Frame>
  );
}

function NoteGroup({ title, notes, onDelete }: { title: string; notes: StudyNote[]; onDelete: (id: string) => void }) {
  const id = useId();
  if (notes.length === 0) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1">
      <h3 id={id} className="m-0 text-sm font-bold">
        {title}
      </h3>
      <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">
        {notes.map((note) => (
          <li key={note.memory_id} className="flex items-center gap-2 py-1">
            <BidiText text={note.text} className="min-w-0 flex-1 text-sm leading-6 wrap-anywhere" />
            <button type="button" onClick={() => onDelete(note.memory_id)} aria-label={`حذف الملاحظة: ${note.text}`} className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0">
              <Trash2 aria-hidden="true" className="size-4 text-fg-muted" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AddNote({ add }: { add: ReturnType<typeof useMemory>["add"] }) {
  const id = useId();
  const [kind, setKind] = useState<StudyNote["kind"]>("goal");
  const [text, setText] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim() && !add.isPending) add.mutate({ kind, text: text.trim() }, { onSuccess: () => setText("") });
  };
  const error = !add.isError
    ? null
    : studyErrorCode(add.error) === "note_not_allowed"
      ? "لا يمكن حفظ هذه الملاحظة. اكتب جملة قصيرة عن دراستك، من دون بريد أو أرقام تواصل."
      : studyErrorCode(add.error) === "memory_full"
        ? "وصلت إلى الحد الأقصى. احذف ملاحظة أولًا."
        : "تعذّر حفظ الملاحظة. حاول مجددًا.";
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 border-t border-line pt-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="ma-field sm:w-40 sm:shrink-0">
          <label htmlFor={`${id}-kind`} className="ma-label">
            النوع
          </label>
          <select id={`${id}-kind`} className="ma-select" value={kind} onChange={(event) => setKind(event.target.value as StudyNote["kind"])}>
            {NOTE_KINDS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
        <div className="ma-field min-w-0 flex-1">
          <label htmlFor={`${id}-text`} className="ma-label">
            أضف ملاحظة
          </label>
          <input
            id={`${id}-text`}
            className="ma-input"
            value={text}
            maxLength={NOTE_MAX}
            placeholder={NOTE_KINDS.find((item) => item.value === kind)?.example}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(event) => {
              setText(event.target.value);
              if (add.isError) add.reset();
            }}
          />
        </div>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="m-0 text-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="sm" className="self-start" disabled={!text.trim() || add.isPending}>
        إضافة
      </Button>
    </form>
  );
}

/** Under an answer: what it added to the notes, with a way to take it back. A note deleted since is not shown. */
export function RememberedNotes({ memory, onOpen }: { memory: NonNullable<StudyAnswer["memory"]>; onOpen: () => void }) {
  const { memory: query, remove } = useMemory();
  const notes = (query.data?.notes ?? []).filter((note) => memory.saved.includes(note.memory_id));
  if (notes.length === 0 && memory.forgotten === 0) return null;
  return (
    <div role="status" className="flex flex-col gap-0.5 border-s-2 border-line ps-3 text-[13px] leading-6 text-fg-muted">
      {notes.map((note) => (
        <p key={note.memory_id} className="m-0">
          سأتذكّر: <BidiText text={note.text} className="text-fg" />{" "}
          <button
            type="button"
            onClick={() => remove.mutate(note.memory_id)}
            aria-label={`لا تتذكّر: ${note.text}`}
            className="relative cursor-pointer border-0 bg-transparent px-1 font-[inherit] text-[13px] font-semibold text-fg underline underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-2.5"
          >
            تراجع
          </button>
        </p>
      ))}
      {memory.forgotten > 0 ? (
        <p className="m-0">
          حُذفت {formatCount(memory.forgotten, NOTE_FORMS)} من{" "}
          <button type="button" onClick={onOpen} className="relative cursor-pointer border-0 bg-transparent p-0 font-[inherit] text-[13px] font-semibold text-fg underline underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-2.5">
            «{TITLE}»
          </button>
        </p>
      ) : null}
    </div>
  );
}
