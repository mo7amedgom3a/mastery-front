import type { StudyOutline } from "@/lib/api/study";

/** What the student chose to study from: whole courses plus single lessons. Both empty = all their courses. */
export type StudyScope = { course_ids: string[]; lesson_ids: number[] };
/** `null`: everything was cleared. It stays on this page (to the API an empty scope means all), so nothing can be asked until something is chosen. */
export type Selection = StudyScope | null;
/** The change would go over the API's own limits. */
export const FULL = "full";

export const ALL_COURSES: StudyScope = { course_ids: [], lesson_ids: [] };
const MAX_COURSES = 50;
const MAX_LESSONS = 200;

export const isAllCourses = (scope: StudyScope) => scope.course_ids.length === 0 && scope.lesson_ids.length === 0;
export const hasCourse = (selection: Selection, courseId: string) => selection !== null && (isAllCourses(selection) || selection.course_ids.includes(courseId));
export const countOf = (scope: StudyScope) => scope.course_ids.length + scope.lesson_ids.length;

const searchable = (outline: StudyOutline | undefined): number[] =>
  (outline?.units ?? []).flatMap((unit) => unit.lessons.filter((lesson) => lesson.searchable).map((lesson) => lesson.lesson_id));

/** "All" written out, so that one course can be taken out of it. */
const spelled = (selection: Selection, all: readonly string[]): StudyScope =>
  selection === null ? ALL_COURSES : isAllCourses(selection) ? { course_ids: [...all], lesson_ids: [] } : selection;

function settled(scope: StudyScope, all: readonly string[]): Selection | typeof FULL {
  if (isAllCourses(scope)) return null;
  if (all.every((id) => scope.course_ids.includes(id))) return ALL_COURSES;
  return scope.course_ids.length <= MAX_COURSES && scope.lesson_ids.length <= MAX_LESSONS ? scope : FULL;
}

/** Select or clear a whole course; `all` are the courses that can be selected. Its single lessons, when known, are dropped either way. */
export function toggleCourse(selection: Selection, courseId: string, all: readonly string[], outline?: StudyOutline): Selection | typeof FULL {
  const scope = spelled(selection, all);
  const own = new Set(searchable(outline));
  const lesson_ids = scope.lesson_ids.filter((id) => !own.has(id));
  const selected = scope.course_ids.includes(courseId);
  return settled({ course_ids: selected ? scope.course_ids.filter((id) => id !== courseId) : [...scope.course_ids, courseId], lesson_ids }, all);
}

/**
 * Select or clear one lesson. Clearing a lesson of a selected course keeps the course's other lessons, and
 * selecting the last missing one selects the course.
 */
export function toggleLesson(selection: Selection, outline: StudyOutline, lessonId: number, all: readonly string[]): Selection | typeof FULL {
  const scope = spelled(selection, all);
  const own = searchable(outline);
  const ownSet = new Set(own);
  const others = scope.lesson_ids.filter((id) => !ownSet.has(id));
  const wholeCourse = scope.course_ids.includes(outline.course_id);
  const before = new Set(wholeCourse ? own : scope.lesson_ids.filter((id) => ownSet.has(id)));
  if (before.has(lessonId)) before.delete(lessonId);
  else before.add(lessonId);
  const courses = scope.course_ids.filter((id) => id !== outline.course_id);
  if (before.size === own.length) return settled({ course_ids: [...courses, outline.course_id], lesson_ids: others }, all);
  return settled({ course_ids: courses, lesson_ids: [...others, ...before] }, all);
}
