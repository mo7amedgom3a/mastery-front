"use client";

import { Square, Trash2 } from "lucide-react";
import { useState } from "react";

import { BidiText } from "@/components/content/bidi";
import { Button, ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { isMaking, type StudyArtifact, type StudyArtifactKind, type StudyDifficulty, type StudyLimits } from "@/lib/api/study";
import { cn } from "@/lib/cn";
import { formatCount, formatDate, formatNumber, formatTimeOfDay } from "@/lib/format";

import { ARTIFACT_KINDS, CARD_FORMS, DIFFICULTIES, QUESTION_FORMS, artifactErrorText, artifactKindLabel, artifactProgressText } from "../model/copy";
import { isAllCourses, type StudyScope } from "../model/scope";
import type { useStudyItems } from "../model/use-study-items";
import { ArtifactIcon } from "./artifact-icon";

const MAX_TOPIC = 200;

/** Make a map, a quiz, cards or a written guide from the selected sources, and the ones made before. */
export function ItemsSection({
  items,
  scope,
  sourcesText,
  limits,
  currentId,
  onOpen,
  onDeleted,
}: {
  items: ReturnType<typeof useStudyItems>;
  scope: StudyScope;
  sourcesText: string;
  limits: StudyLimits | null;
  currentId: string | null;
  onOpen: (id: string) => void;
  onDeleted: (id: string) => void;
}) {
  const [topic, setTopic] = useState("");
  const [missing, setMissing] = useState(false);
  const [picked, setPicked] = useState<StudyArtifactKind>("mind_map");
  const [count, setCount] = useState<number | undefined>();
  const [difficulty, setDifficulty] = useState<StudyDifficulty | undefined>();
  const kind = ARTIFACT_KINDS.find((entry) => entry.value === picked) ?? ARTIFACT_KINDS[0];
  // "Everything" is too wide to make something of: without a topic, one course or some lessons are needed.
  const needsTopic = isAllCourses(scope) || (scope.lesson_ids.length === 0 && scope.course_ids.length > 1);
  const exhausted = limits !== null && limits.items_left <= 0;
  const error = missing ? "اكتب موضوعًا، أو اختر دورة واحدة أو دروسًا من المصادر." : exhausted ? null : items.createError;

  const create = async () => {
    if (needsTopic && !topic.trim()) {
      setMissing(true);
      document.getElementById("study-topic")?.focus();
      return;
    }
    try {
      await items.create({ kind: kind.value, topic: topic.trim(), scope, ...(kind.counts ? { count, difficulty } : {}) });
      setTopic("");
    } catch {
      // `createError` says why; the topic stays.
    }
  };

  return (
    <>
      <section aria-labelledby="study-create-title" className="flex flex-col gap-2">
        <h3 id="study-create-title" className="m-0 flex items-baseline justify-between gap-2 text-sm font-bold">
          أنشئ من محاضراتك
          {limits && !exhausted ? (
            <span className="text-xs font-normal text-fg-muted tabular-nums">
              بقي {formatNumber(limits.items_left)} من {formatNumber(limits.items_limit)} لليوم
            </span>
          ) : null}
        </h3>
        {exhausted ? (
          <div role="status" className="flex flex-col gap-2 rounded-ctl bg-(--fill-soft) p-3 text-sm leading-6">
            <p className="m-0">
              استخدمت حد اليوم كله ({formatNumber(limits.items_limit)}). تتجدد الساعة {formatTimeOfDay(new Date(limits.resets_at))}.
            </p>
            {limits.plan ? null : (
              <ButtonLink href={routes.subscriptions} size="sm">
                اشترك لحد أعلى
              </ButtonLink>
            )}
          </div>
        ) : (
          <>
            <div className="ma-field">
              <label htmlFor="study-topic" className="ma-label">
                الموضوع{needsTopic ? "" : " (اختياري)"}
              </label>
              <input
                id="study-topic"
                dir="auto"
                value={topic}
                maxLength={MAX_TOPIC}
                onChange={(event) => {
                  setTopic(event.target.value);
                  setMissing(false);
                  items.clearError();
                }}
                placeholder="مثل: إدارة ضغوط العمل"
                aria-invalid={missing || undefined}
                aria-describedby={error ? "study-topic-error" : "study-topic-sources"}
                className="ma-input text-base md:text-sm"
              />
            </div>
            <p id="study-topic-sources" className="m-0 text-xs leading-5 text-fg-muted">
              من: <BidiText text={sourcesText} />
            </p>
            {error ? (
              <p id="study-topic-error" role="alert" className="m-0 text-sm leading-6 text-danger">
                {error}
              </p>
            ) : null}
            <fieldset className="m-0 grid grid-cols-2 gap-2 border-0 p-0">
              <legend className="ma-label mb-1 p-0">النوع</legend>
              {ARTIFACT_KINDS.map((entry) => (
                <label
                  key={entry.value}
                  className={cn(
                    "flex min-h-12 cursor-pointer items-center gap-2 rounded-ctl border px-2.5 py-1.5 has-focus-visible:outline-2 has-focus-visible:outline-focus",
                    entry.value === picked ? "border-fg bg-(--fill-soft)" : "border-line hover:border-fg",
                  )}
                >
                  <input
                    type="radio"
                    name="study-kind"
                    value={entry.value}
                    checked={entry.value === picked}
                    onChange={() => {
                      setPicked(entry.value);
                      setCount(undefined);
                    }}
                    className="sr-only"
                  />
                  <ArtifactIcon kind={entry.value} />
                  <span className="min-w-0 text-sm leading-5 font-semibold">{entry.label}</span>
                </label>
              ))}
            </fieldset>
            <p aria-live="polite" className="m-0 text-xs leading-5 text-fg-muted">
              {kind.hint}
            </p>
            {kind.counts ? (
              <div className="grid grid-cols-2 gap-2">
                <div className="ma-field">
                  <label htmlFor="study-count" className="ma-label">
                    العدد
                  </label>
                  <select id="study-count" className="ma-select" value={count ?? kind.counts[0]} onChange={(event) => setCount(Number(event.target.value))}>
                    {[...kind.counts]
                      .sort((a, b) => a - b)
                      .map((value) => (
                        <option key={value} value={value}>
                          {formatCount(value, kind.value === "flashcards" ? CARD_FORMS : QUESTION_FORMS)}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="ma-field">
                  <label htmlFor="study-difficulty" className="ma-label">
                    المستوى
                  </label>
                  <select
                    id="study-difficulty"
                    className="ma-select"
                    value={difficulty ?? ""}
                    onChange={(event) => setDifficulty(DIFFICULTIES.find((entry) => entry.value === event.target.value)?.value)}
                  >
                    <option value="">متنوّع</option>
                    {DIFFICULTIES.map((entry) => (
                      <option key={entry.value} value={entry.value}>
                        {entry.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : null}
            <Button block variant="secondary" disabled={items.creating !== null} onClick={() => void create()}>
              {items.creating ? "يبدأ…" : "أنشئ"}
            </Button>
          </>
        )}
      </section>

      <section aria-labelledby="study-items-title" className="flex flex-col gap-1">
        <h3 id="study-items-title" className="m-0 mb-1 text-sm font-bold">
          ما أنشأته
        </h3>
        <p aria-live="polite" className="sr-only">
          {items.announcement}
        </p>
        {items.failed ? (
          <p className="m-0 text-sm leading-6 text-fg-muted">تعذّر تحميل ما أنشأته. أعد فتح الصفحة بعد قليل.</p>
        ) : items.items.length === 0 ? (
          <p className="m-0 text-sm leading-6 text-fg-muted">يُحفظ هنا كل ما تنشئه لتعود إليه متى شئت.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {items.items.map((item) => (
              <ItemRow
                key={item.artifact_id}
                item={item}
                current={item.artifact_id === currentId}
                onOpen={onOpen}
                onStop={items.stop}
                onDelete={async (id) => {
                  await items.remove(id);
                  onDeleted(id);
                }}
              />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function ItemRow({
  item,
  current,
  onOpen,
  onStop,
  onDelete,
}: {
  item: StudyArtifact;
  current: boolean;
  onOpen: (id: string) => void;
  onStop: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [asking, setAsking] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const making = isMaking(item);
  const run = (work: Promise<void>) => {
    setState("busy");
    work.then(
      () => setState("idle"),
      () => setState("failed"),
    );
  };

  if (asking) {
    return (
      <li className="flex flex-col gap-2 rounded-ctl bg-(--fill-soft) p-3 text-sm">
        <p className="m-0">
          حذف «<BidiText text={item.title} />»{item.status === "done" && item.version > 1 ? " بكل نسخه" : ""}؟
        </p>
        {state === "failed" ? (
          <p role="alert" className="m-0 text-danger">
            تعذّر الحذف.
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" disabled={state === "busy"} onClick={() => run(onDelete(item.artifact_id))}>
            حذف
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
            إلغاء
          </Button>
        </div>
      </li>
    );
  }
  const details = making ? artifactProgressText(item) : item.status === "done" ? `${artifactKindLabel(item.kind)} · ${formatDate(item.created_at)}` : artifactErrorText(item);
  const text = (
    <span className="min-w-0 flex-1">
      <BidiText text={item.title} className="block truncate text-sm font-medium" />
      <span className={cn("block text-xs leading-5 text-fg-muted", item.status === "done" && "truncate")}>{state === "failed" ? "تعذّر إيقافه. حاول مجددًا." : details}</span>
    </span>
  );
  return (
    <li className={cn("flex items-center rounded-ctl", current && "bg-(--fill-soft)", item.status === "done" && !current && "hover:bg-(--fill-soft)")}>
      {item.status === "done" ? (
        <button
          type="button"
          onClick={() => onOpen(item.artifact_id)}
          aria-current={current ? "true" : undefined}
          className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent px-3 py-1.5 text-start font-[inherit] text-fg"
        >
          <ArtifactIcon kind={item.kind} />
          {text}
        </button>
      ) : (
        <div className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-3 py-1.5">
          <ArtifactIcon kind={item.kind} making={making} />
          {text}
        </div>
      )}
      <button
        type="button"
        disabled={state === "busy"}
        onClick={() => {
          if (making) run(onStop(item.artifact_id));
          else {
            setState("idle");
            setAsking(true);
          }
        }}
        aria-label={making ? `إيقاف تجهيز: ${item.title}` : `حذف: ${item.title}`}
        className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0"
      >
        {making ? <Square aria-hidden="true" className="size-4 text-fg-muted" /> : <Trash2 aria-hidden="true" className="size-4 text-fg-muted" />}
      </button>
    </li>
  );
}
