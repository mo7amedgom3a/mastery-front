"use client";

import { Square, Trash2 } from "lucide-react";
import { useState } from "react";

import { BidiText } from "@/components/content/bidi";
import { Button, ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { isMaking, type StudyArtifact, type StudyArtifactKind, type StudyDifficulty, type StudyLimits, type StudyPoints } from "@/lib/api/study";
import { ScrollArrows } from "@/components/ui/scroll-arrows";
import { cn } from "@/lib/cn";
import { formatCount, formatDate, formatNumber, formatTimeOfDay } from "@/lib/format";

import { ARTIFACT_KINDS, CARD_FORMS, createLabel, DIFFICULTIES, QUESTION_FORMS, artifactErrorText, artifactKindLabel, artifactProgressText } from "../model/copy";
import { costOf, itemBlock } from "../model/points";
import { ALL_COURSES, filesOf, isAllCourses, type Selection } from "../model/scope";
import { useInstantCheck } from "../model/use-instant-check";
import type { useStudyItems } from "../model/use-study-items";
import { ArtifactIcon } from "./artifact-icon";
import { PointsButton, PointsEstimate, PointsUsedUp } from "./points";
import { Switch } from "./switch";

/** Make a map, a quiz, cards or a written guide from the selected sources. */
export function CreateSection({
  items,
  selection,
  sourcesText,
  limits,
  points,
  onOpenSources,
  onCreated,
}: {
  items: ReturnType<typeof useStudyItems>;
  selection: Selection;
  sourcesText: string;
  limits: StudyLimits | null;
  points: StudyPoints | null;
  onOpenSources: () => void;
  /** Something started: the results tab takes over, so the student sees it being made. */
  onCreated: () => void;
}) {
  const [instant, setInstant] = useInstantCheck();
  const [missing, setMissing] = useState(false);
  const [picked, setPicked] = useState<StudyArtifactKind>("mind_map");
  const [count, setCount] = useState<number | undefined>();
  const [difficulty, setDifficulty] = useState<StudyDifficulty | undefined>();
  const kind = ARTIFACT_KINDS.find((entry) => entry.value === picked) ?? ARTIFACT_KINDS[0];
  // "Everything" is too wide to make something of: one course, some lessons or files are needed.
  const scope = selection ?? ALL_COURSES;
  // A single file or a few files name the item well enough; several courses do not.
  const tooWide = isAllCourses(scope) || (scope.lesson_ids.length === 0 && filesOf(scope).length === 0 && scope.course_ids.length > 1);
  const blockedBy = itemBlock(limits, points, kind.value);
  const exhausted = blockedBy === "day";
  const error = missing && tooWide ? "اختر دورة واحدة أو دروسًا أو ملفًا من المصادر." : exhausted ? null : items.createError;

  const create = async () => {
    if (!selection) {
      onOpenSources();
      return;
    }
    if (tooWide) {
      setMissing(true);
      onOpenSources();
      return;
    }
    setMissing(false);
    try {
      await items.create({ kind: kind.value, topic: "", scope, ...(kind.counts ? { count, difficulty } : {}) });
      onCreated();
    } catch {
      // `createError` says why.
    }
  };

  return (
    <section aria-labelledby="study-create-title" className="flex flex-col gap-3">
        <h3 id="study-create-title" className="m-0 flex items-baseline justify-between gap-2 text-base leading-7 font-bold">
          ماذا تريد أن تنشئ؟
          {points ? (
            <PointsButton points={points} />
          ) : limits && !exhausted ? (
            <span className="text-[13px] font-normal text-fg-muted tabular-nums">
              بقي {formatNumber(limits.items_left)} من {formatNumber(limits.items_limit)} لليوم
            </span>
          ) : null}
        </h3>
        {exhausted && limits ? (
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
            <fieldset className="m-0 grid grid-cols-2 gap-2 border-0 p-0">
              <legend className="sr-only">النوع</legend>
              {ARTIFACT_KINDS.map((entry) => (
                <label
                  key={entry.value}
                  className={cn(
                    "flex min-h-12 cursor-pointer items-center gap-2 rounded-ctl border px-2.5 py-1.5 has-focus-visible:outline-2 has-focus-visible:outline-focus",
                    entry.value === picked ? "border-fg bg-(--fill-soft) ring-1 ring-fg" : "border-line hover:border-fg",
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
            <p aria-live="polite" className="m-0 text-[13px] leading-5 text-fg-muted">
              {kind.hint}
            </p>
            <p id="study-topic-sources" className="-mt-1 m-0 text-[13px] leading-5 text-fg-muted">
              {selection ? (
                <>
                  من: <BidiText text={sourcesText} />
                </>
              ) : (
                "لم تحدد أي مصدر."
              )}
            </p>
            {error ? (
              <p id="study-topic-error" role="alert" className="m-0 text-sm leading-6 text-danger">
                {error}
              </p>
            ) : null}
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
            {kind.value === "quiz" ? <Switch label="تصحيح فوري بعد كل سؤال" hint={instant ? undefined : "تظهر الإجابات الصحيحة مع النتيجة"} checked={instant} onChange={setInstant} /> : null}
            {points && blockedBy === "points" ? <PointsUsedUp points={points} needed={costOf(points, kind.value)?.maximum} /> : points ? <PointsEstimate points={points} kind={kind.value} /> : null}
            <Button block disabled={items.creating !== null || blockedBy === "points"} onClick={() => void create()} className="h-auto min-h-12 whitespace-normal">
              {items.creating ? "يبدأ…" : selection ? createLabel(kind.value, count ?? kind.counts?.[0]) : "اختر المصادر أولًا"}
            </Button>
          </>
        )}
    </section>
  );
}

/** Everything made before, and what is being made now: one filter chip per kind there is, then a card each. */
export function ItemsList({ items, currentId, onOpen, onDeleted }: { items: ReturnType<typeof useStudyItems>; currentId: string | null; onOpen: (id: string) => void; onDeleted: (id: string) => void }) {
  const [filter, setFilter] = useState<string>("all");
  const kinds = ARTIFACT_KINDS.flatMap((entry) => {
    const count = items.items.filter((item) => item.kind === entry.value).length;
    return count > 0 ? [{ value: entry.value as string, label: entry.label, count }] : [];
  });
  // A kind whose last item was deleted leaves its filter.
  const active = filter === "all" || kinds.some((entry) => entry.value === filter) ? filter : "all";
  const shown = active === "all" ? items.items : items.items.filter((item) => item.kind === active);
  return (
    <section aria-labelledby="study-items-title" className="flex flex-col gap-3">
      <h3 id="study-items-title" className="m-0 text-base leading-7 font-bold">
        ما أنشأته
      </h3>
      <p aria-live="polite" className="sr-only">
        {items.announcement}
      </p>
      {items.failed ? (
        <p className="m-0 text-sm leading-6 text-fg-muted">تعذّر تحميل ما أنشأته. أعد فتح الصفحة بعد قليل.</p>
      ) : items.loading ? (
        <Skeleton className="h-24" />
      ) : items.items.length === 0 ? (
        <p className="m-0 rounded-ctl border border-dashed border-line p-4 text-sm leading-6 text-fg-muted">
          لم تنشئ شيئًا بعد. اختر من «إنشاء» خريطة ذهنية أو مخططًا أو اختبارًا، وستجده هنا متى شئت.
        </p>
      ) : (
        <>
          {kinds.length > 1 ? (
            <ScrollArrows className="-mx-4">
            <div role="group" aria-label="تصفية حسب النوع" className="flex gap-2 overflow-x-auto px-4">
              {[{ value: "all", label: "الكل", count: items.items.length }, ...kinds].map((entry) => (
                <button
                  key={entry.value}
                  type="button"
                  aria-pressed={entry.value === active}
                  onClick={() => setFilter(entry.value)}
                  className={cn(
                    "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 font-[inherit] text-[13px] font-semibold",
                    entry.value === active ? "border-fg bg-fg text-surface" : "border-line bg-transparent text-fg hover:border-fg",
                  )}
                >
                  {entry.value === "all" ? null : <ArtifactIcon kind={entry.value} small />}
                  {entry.label}
                  <span className="font-normal tabular-nums opacity-70">{formatNumber(entry.count)}</span>
                </button>
              ))}
            </div>
            </ScrollArrows>
          ) : null}
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {shown.map((item) => (
              <ItemRow
                key={item.artifact_id}
                item={item}
                current={item.artifact_id === currentId}
                fresh={items.isFresh(item.artifact_id)}
                onOpen={onOpen}
                onStop={items.stop}
                onDelete={async (id) => {
                  await items.remove(id);
                  onDeleted(id);
                }}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function ItemRow({
  item,
  current,
  fresh,
  onOpen,
  onStop,
  onDelete,
}: {
  item: StudyArtifact;
  current: boolean;
  /** Finished during this visit and not opened yet. */
  fresh: boolean;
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
      <li className="flex flex-col gap-2 rounded-panel bg-(--fill-soft) p-3 text-sm">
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
  const failed = !making && item.status !== "done";
  const details = making ? artifactProgressText(item) : item.status === "done" ? formatDate(item.created_at) : artifactErrorText(item);
  return (
    <li
      className={cn(
        "flex items-start gap-1 rounded-panel border p-1 transition-colors",
        fresh ? "border-accent bg-(--fill-soft)" : current ? "border-fg bg-(--fill-soft)" : "border-line",
        item.status === "done" && !current && !fresh && "hover:border-fg",
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3 p-2">
        <span className="grid size-10 shrink-0 place-items-center rounded-ctl bg-coral/10">
          <ArtifactIcon kind={item.kind} making={making} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-x-2 text-xs leading-5 font-semibold text-fg-muted">
            {artifactKindLabel(item.kind)}
            {fresh ? <span className="rounded-full bg-accent px-1.5 text-on-accent">جديد</span> : null}
          </span>
          <BidiText text={item.title} className="line-clamp-2 text-sm leading-6 font-bold" />
          <span className={cn("block text-[13px] leading-5", failed || state === "failed" ? "text-danger" : "text-fg-muted")}>{state === "failed" ? "تعذّر إيقافه. حاول مجددًا." : details}</span>
          {making ? (
            <span aria-hidden="true" className="mt-1 block h-1 overflow-hidden rounded-full bg-(--fill-soft)">
              <span className="block h-full w-1/3 animate-pulse rounded-full bg-fg/60" />
            </span>
          ) : null}
          {item.status === "done" ? (
            <Button
              size="sm"
              variant={fresh ? "primary" : "secondary"}
              title={item.title}
              onClick={() => onOpen(item.artifact_id)}
              aria-current={current ? "true" : undefined}
              aria-label={`افتح: ${item.title}`}
              className="mt-1 self-start"
            >
              {current ? "مفتوح الآن" : "افتح"}
            </Button>
          ) : null}
        </span>
      </div>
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
        className="ma-btn ma-btn--bare ma-btn--icon size-10 min-h-10 shrink-0"
      >
        {making ? <Square aria-hidden="true" className="size-4 text-fg-muted" /> : <Trash2 aria-hidden="true" className="size-4 text-fg-muted" />}
      </button>
    </li>
  );
}
