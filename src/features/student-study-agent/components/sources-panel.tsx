"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, CircleCheck, LoaderCircle, Search } from "lucide-react";
import { useState } from "react";

import { BidiText } from "@/components/content/bidi";
import { cn } from "@/lib/cn";
import { markStudyLesson, studyKeys, studyQueries, type StudyCourse, type StudyLesson, type StudyMark, type StudyOutline } from "@/lib/api/study";
import { formatClock, formatCount, formatNumber } from "@/lib/format";

import { LESSON_FORMS } from "../model/copy";
import { ALL_COURSES, isAllCourses, toggleCourse, toggleLesson, type StudyScope } from "../model/scope";

/** Show a filter box once the list no longer fits in a glance. */
const FILTER_FROM = 8;

/** What the answers are drawn from: all the student's courses, or the courses and lessons ticked here. */
export function SourcesPanel({
  courses,
  partial,
  scope,
  onChange,
}: {
  courses: StudyCourse[];
  /** The LMS did not answer, so some courses may be missing. */
  partial: boolean;
  scope: StudyScope;
  onChange: (scope: StudyScope) => void;
}) {
  const [filter, setFilter] = useState("");
  const [full, setFull] = useState(false);
  const needle = filter.trim().toLowerCase();
  const shown = needle ? courses.filter((course) => course.title.toLowerCase().includes(needle)) : courses;
  const change = (next: StudyScope | null) => {
    setFull(next === null);
    if (next) onChange(next);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <label className="ma-check min-h-11 px-3">
        <input type="checkbox" checked={isAllCourses(scope)} onChange={() => change(ALL_COURSES)} />
        <span className="text-sm font-semibold">كل دوراتي</span>
      </label>
      {courses.length >= FILTER_FROM ? (
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted" />
          <input
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            aria-label="ابحث في دوراتك"
            placeholder="ابحث في دوراتك"
            className="ma-input min-h-11 w-full ps-9 text-sm"
          />
        </div>
      ) : null}
      {full ? (
        <p role="alert" className="m-0 text-sm text-danger">
          وصلت إلى الحد الأقصى للاختيار. اختر الدورة كاملة بدل دروسها، أو ألغِ بعض المصادر.
        </p>
      ) : null}
      <ul aria-label="دوراتك" className="m-0 flex min-h-0 flex-1 list-none flex-col gap-1 overflow-y-auto p-0">
        {shown.map((course) => (
          <CourseRow key={course.course_id} course={course} scope={scope} onChange={change} />
        ))}
        {shown.length === 0 ? <li className="px-3 text-sm text-fg-muted">لا توجد دورة بهذا الاسم.</li> : null}
      </ul>
      {partial ? <p className="m-0 text-xs leading-5 text-fg-muted">تعذّر الوصول إلى منصة التعلّم الآن، وقد تكون بعض دوراتك غير ظاهرة.</p> : null}
    </div>
  );
}

function CourseRow({ course, scope, onChange }: { course: StudyCourse; scope: StudyScope; onChange: (scope: StudyScope | null) => void }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const outline = useQuery({ ...studyQueries.outline(course.course_id), enabled: open });
  const whole = scope.course_ids.includes(course.course_id);
  const known = outline.data ?? queryClient.getQueryData<StudyOutline>(studyKeys.outline(course.course_id));
  const picked = whole
    ? 0
    : (known?.units ?? []).reduce((sum, unit) => sum + unit.lessons.filter((lesson) => scope.lesson_ids.includes(lesson.lesson_id)).length, 0);
  const empty = course.searchable_lessons === 0;
  const listId = `study-lessons-${course.course_id}`;

  return (
    <li className="rounded-ctl">
      <div className="flex items-start gap-1">
        <label className={cn("ma-check min-h-11 min-w-0 flex-1 items-start py-2 ps-3", empty && "cursor-default")}>
          <input
            type="checkbox"
            className="mt-0.5 shrink-0 disabled:opacity-40"
            checked={whole}
            disabled={empty}
            onChange={() => onChange(toggleCourse(scope, course.course_id, known))}
          />
          <span className="flex min-w-0 flex-col">
            <BidiText text={course.title} className={cn("text-sm leading-6 font-medium", empty && "text-fg-muted")} />
            <span className="text-xs leading-5 text-fg-muted">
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
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-label={`دروس ${course.title}`}
          className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0"
        >
          <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform", open && "rotate-180")} />
        </button>
      </div>
      {open ? (
        <div id={listId} className="flex flex-col gap-3 ps-3 pb-3">
          {outline.isPending ? (
            <p role="status" className="m-0 flex items-center gap-2 text-sm text-fg-muted">
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              نحمّل الدروس…
            </p>
          ) : outline.isError || !outline.data ? (
            <p className="m-0 text-sm text-fg-muted">
              تعذّر تحميل الدروس.{" "}
              <button type="button" onClick={() => void outline.refetch()} className="cursor-pointer border-0 bg-transparent p-0 font-[inherit] text-accent underline">
                حاول مجددًا
              </button>
            </p>
          ) : (
            outline.data.units.map((unit) => (
              <section key={unit.unit_id} aria-label={unit.name} className="flex flex-col gap-0.5">
                <p className="m-0 text-xs leading-6 font-semibold text-fg-muted">
                  <BidiText text={unit.name} />
                </p>
                <ul className="m-0 flex list-none flex-col p-0">
                  {unit.lessons.map((lesson) => (
                    <LessonRow
                      key={lesson.lesson_id}
                      lesson={lesson}
                      courseId={course.course_id}
                      checked={lesson.searchable && (whole || scope.lesson_ids.includes(lesson.lesson_id))}
                      onToggle={() => onChange(toggleLesson(scope, outline.data, lesson.lesson_id))}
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
        <input type="checkbox" className="shrink-0 disabled:opacity-40" checked={checked} disabled={!lesson.searchable} onChange={onToggle} />
        <span className={cn("min-w-0 text-sm leading-5", !lesson.searchable && "text-fg-muted")}>
          <BidiText text={lesson.name} />
          {failed ? (
            <span role="alert" className="block text-xs text-danger">
              تعذّر حفظ العلامة
            </span>
          ) : !lesson.searchable ? (
            <span className="block text-xs text-fg-muted">لا يوجد نص لهذا الدرس</span>
          ) : length ? (
            <span className="ms-1.5 text-xs text-fg-muted tabular-nums">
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
        <CircleCheck aria-hidden="true" className={cn("size-5", studied ? "text-accent" : "text-fg-muted opacity-50")} />
      </button>
    </li>
  );
}
