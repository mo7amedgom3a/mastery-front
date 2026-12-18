"use client";

import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, CircleCheck, LoaderCircle, Search } from "lucide-react";
import { useState, type ReactNode } from "react";

import { BidiText } from "@/components/content/bidi";
import { cn } from "@/lib/cn";
import { markStudyLesson, studyKeys, studyQueries, type StudyCourse, type StudyLesson, type StudyMark, type StudyOutline } from "@/lib/api/study";
import { formatClock, formatCount, formatNumber } from "@/lib/format";

import { LESSON_FORMS } from "../model/copy";
import { ALL_COURSES, FULL, hasCourse, isAllCourses, toggleCourse, toggleLesson, type Everything, type Selection } from "../model/scope";
import { MyFiles } from "./my-files";

/** Searching looks inside the lessons too, for as many courses as can be asked about at once. */
const SEARCH_LESSONS_IN = 12;
const SEARCH_FROM = 2;

/** Ink rather than the accent: a long list of ticks should not shout. The dash means "some of its lessons". */
const TICK =
  "relative shrink-0 border-fg-muted! checked:border-fg! checked:bg-fg! checked:after:bg-surface! disabled:opacity-40 data-[part=true]:border-fg! data-[part=true]:after:h-0.5 data-[part=true]:after:w-2.5 data-[part=true]:after:rounded-full data-[part=true]:after:bg-fg data-[part=true]:after:content-['']";

/** What the answers are drawn from: all the student's courses, or the courses and lessons ticked here. */
export function SourcesPanel({
  courses,
  partial,
  selection,
  onChange,
}: {
  courses: StudyCourse[];
  /** The LMS did not answer, so some courses may be missing. */
  partial: boolean;
  selection: Selection;
  onChange: (selection: Selection) => void;
}) {
  const [filter, setFilter] = useState("");
  const [full, setFull] = useState(false);
  const needle = filter.trim().toLowerCase();
  // Fails on a backend older than this page: no files are shown then.
  const files = useQuery(studyQueries.files());
  const all: Everything = {
    courses: courses.filter((course) => course.searchable_lessons > 0).map((course) => course.course_id),
    files: (files.data?.files ?? []).filter((file) => file.status === "ready").map((file) => file.file_id),
  };
  const inside = useQueries({
    queries: courses.slice(0, SEARCH_LESSONS_IN).map((course) => ({ ...studyQueries.outline(course.course_id), enabled: needle.length >= SEARCH_FROM })),
    combine: (results) => ({
      loading: results.some((result) => result.isLoading),
      outlines: new Map(results.flatMap((result) => (result.data ? [[result.data.course_id, result.data] as const] : []))),
    }),
  });
  const hasLesson = (courseId: string) =>
    needle.length >= SEARCH_FROM && Boolean(inside.outlines.get(courseId)?.units.some((unit) => unit.lessons.some((lesson) => lesson.name.toLowerCase().includes(needle))));
  const shown = needle ? courses.filter((course) => course.title.toLowerCase().includes(needle) || hasLesson(course.course_id)) : courses;
  const change = (next: Selection | typeof FULL) => {
    setFull(next === FULL);
    if (next !== FULL) onChange(next);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted" />
        <input
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          aria-label="ابحث في المصادر"
          placeholder="ابحث عن دورة أو درس أو ملف"
          className="ma-input min-h-11 w-full ps-9 text-base md:text-sm"
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <Bulk disabled={(all.courses.length === 0 && all.files.length === 0) || (selection !== null && isAllCourses(selection))} onClick={() => change(ALL_COURSES)}>
          تحديد الكل
        </Bulk>
        <Bulk disabled={selection === null} onClick={() => change(null)}>
          إلغاء التحديد
        </Bulk>
      </div>
      {full ? (
        <p role="alert" className="m-0 text-sm leading-6 text-danger">
          وصلت إلى الحد الأقصى للاختيار. اختر الدورة كاملة بدل دروسها، أو ألغِ بعض المصادر.
        </p>
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain">
        {files.data ? <MyFiles data={files.data} selection={selection} all={all} needle={needle} tick={TICK} onChange={change} /> : null}
        {files.data ? <h3 className="m-0 text-sm leading-6 font-bold">دوراتي</h3> : null}
        <ul aria-label="دوراتك" className="m-0 flex list-none flex-col p-0">
          {shown.map((course) => (
            <CourseRow
              key={course.course_id}
              course={course}
              selection={selection}
              all={all}
              // A course found by its own name shows all its lessons; one found by a lesson shows only those.
              needle={needle && !course.title.toLowerCase().includes(needle) ? needle : ""}
              onChange={change}
            />
          ))}
          {shown.length === 0 ? (
            <li role="status" className="px-2 py-3 text-sm leading-6 text-fg-muted">
              {inside.loading ? "يبحث في الدروس…" : "لا توجد دورة أو درس بهذا الاسم."}
            </li>
          ) : null}
        </ul>
      </div>
      {partial ? <p className="m-0 text-[13px] leading-5 text-fg-muted">تعذّر الوصول إلى منصة التعلّم الآن، وقد تكون بعض دوراتك غير ظاهرة.</p> : null}
    </div>
  );
}

function Bulk({ disabled, onClick, children }: { disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="min-h-10 cursor-pointer rounded-ctl border-0 bg-transparent px-2 font-[inherit] text-[13px] font-semibold text-fg underline underline-offset-4 hover:bg-(--fill-soft) disabled:cursor-default disabled:text-fg-muted disabled:no-underline disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

function CourseRow({ course, selection, all, needle, onChange }: { course: StudyCourse; selection: Selection; all: Everything; needle: string; onChange: (selection: Selection | typeof FULL) => void }) {
  const queryClient = useQueryClient();
  const [opened, setOpened] = useState(false);
  const open = opened || needle !== "";
  const outline = useQuery({ ...studyQueries.outline(course.course_id), enabled: open });
  const empty = course.searchable_lessons === 0;
  const whole = !empty && hasCourse(selection, course.course_id);
  const known = outline.data ?? queryClient.getQueryData<StudyOutline>(studyKeys.outline(course.course_id));
  const lessonIds = selection?.lesson_ids ?? [];
  const picked = whole ? 0 : (known?.units ?? []).reduce((sum, unit) => sum + unit.lessons.filter((lesson) => lessonIds.includes(lesson.lesson_id)).length, 0);
  const listId = `study-lessons-${course.course_id}`;
  const units = (outline.data?.units ?? [])
    .map((unit) => ({ ...unit, lessons: needle ? unit.lessons.filter((lesson) => lesson.name.toLowerCase().includes(needle)) : unit.lessons }))
    .filter((unit) => unit.lessons.length > 0);

  return (
    <li className="border-b border-line last:border-b-0">
      <div className="flex items-start gap-1">
        <label className={cn("ma-check min-h-12 min-w-0 flex-1 items-start py-2.5 ps-1", empty && "cursor-default")}>
          <input
            type="checkbox"
            className={cn("mt-0.5", TICK)}
            data-part={picked > 0}
            checked={whole}
            disabled={empty}
            onChange={() => onChange(toggleCourse(selection, course.course_id, all, known))}
          />
          <span className="flex min-w-0 flex-col">
            <BidiText text={course.title} className={cn("text-sm leading-6 font-semibold", empty && "text-fg-muted")} />
            <span className="text-[13px] leading-5 text-fg-muted">
              {empty
                ? "لم تُجهّز محاضراتها للمذاكرة بعد"
                : picked > 0
                  ? `اخترت ${formatCount(picked, LESSON_FORMS)}`
                  : course.searchable_lessons < course.lessons
                    ? `${formatNumber(course.searchable_lessons)} من ${formatCount(course.lessons, LESSON_FORMS)} جاهزة للمذاكرة`
                    : formatCount(course.lessons, LESSON_FORMS)}
            </span>
          </span>
        </label>
        <button
          type="button"
          onClick={() => setOpened((value) => !value)}
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-label={`دروس ${course.title}`}
          className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0"
        >
          <ChevronDown aria-hidden="true" className={cn("size-4 text-fg-muted transition-transform", open && "rotate-180")} />
        </button>
      </div>
      {open ? (
        <div id={listId} className="flex flex-col gap-3 ps-8 pb-3">
          {outline.isPending ? (
            <p role="status" className="m-0 flex items-center gap-2 text-sm text-fg-muted">
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              نحمّل الدروس…
            </p>
          ) : outline.isError || !outline.data ? (
            <p className="m-0 text-sm text-fg-muted">
              تعذّر تحميل الدروس.{" "}
              <button type="button" onClick={() => void outline.refetch()} className="cursor-pointer border-0 bg-transparent p-0 font-[inherit] text-fg underline">
                حاول مجددًا
              </button>
            </p>
          ) : (
            units.map((unit) => (
              <section key={unit.unit_id} aria-label={unit.name} className="flex flex-col gap-0.5">
                <p className="m-0 text-[13px] leading-6 font-semibold text-fg-muted">
                  <BidiText text={unit.name} />
                </p>
                <ul className="m-0 flex list-none flex-col p-0">
                  {unit.lessons.map((lesson) => (
                    <LessonRow
                      key={lesson.lesson_id}
                      lesson={lesson}
                      courseId={course.course_id}
                      checked={lesson.searchable && (whole || lessonIds.includes(lesson.lesson_id))}
                      onToggle={() => onChange(toggleLesson(selection, outline.data, lesson.lesson_id, all))}
                    />
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      ) : null}
    </li>
  );
}

function LessonRow({ lesson, courseId, checked, onToggle }: { lesson: StudyLesson; courseId: string; checked: boolean; onToggle: () => void }) {
  const queryClient = useQueryClient();
  const [failed, setFailed] = useState(false);
  const studied = lesson.mark === "studied";
  const length = formatClock(lesson.duration_seconds);

  const setMark = async () => {
    const key = studyKeys.outline(courseId);
    const put = (mark: StudyMark) =>
      queryClient.setQueryData<StudyOutline>(key, (current) =>
        current
          ? {
              ...current,
              units: current.units.map((unit) => ({
                ...unit,
                lessons: unit.lessons.map((item) => (item.lesson_id === lesson.lesson_id ? { ...item, mark } : item)),
              })),
            }
          : current,
      );
    const next: StudyMark = studied ? null : "studied";
    setFailed(false);
    put(next);
    try {
      await markStudyLesson(lesson.lesson_id, next);
    } catch {
      put(lesson.mark as StudyMark);
      setFailed(true);
    }
  };

  return (
    <li className="flex items-center gap-1">
      <label className={cn("ma-check min-h-11 min-w-0 flex-1 gap-2.5 py-1", !lesson.searchable && "cursor-default")}>
        <input type="checkbox" className={TICK} checked={checked} disabled={!lesson.searchable} onChange={onToggle} />
        <span className={cn("min-w-0 text-sm leading-5", !lesson.searchable && "text-fg-muted")}>
          <BidiText text={lesson.name} />
          {failed ? (
            <span role="alert" className="block text-xs text-danger">
              تعذّر حفظ العلامة
            </span>
          ) : !lesson.searchable ? (
            <span className="block text-[13px] text-fg-muted">لا يوجد نص لهذا الدرس</span>
          ) : length ? (
            <span className="ms-1.5 text-[13px] text-fg-muted tabular-nums">
              <bdi dir="ltr">{length}</bdi>
            </span>
          ) : null}
        </span>
      </label>
      <button
        type="button"
        onClick={() => void setMark()}
        aria-pressed={studied}
        aria-label={`ذاكرت هذا الدرس: ${lesson.name}`}
        title={studied ? "ذاكرته" : "علّم أنك ذاكرته"}
        className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0"
      >
        <CircleCheck aria-hidden="true" className={cn("size-5", studied ? "fill-fg text-surface" : "text-fg-muted opacity-60")} />
      </button>
    </li>
  );
}
