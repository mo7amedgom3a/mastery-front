import type { StudyOutline } from "@/lib/api/study";

/** What the student chose to study from: whole courses, single lessons and their own files. All empty = all their courses and all their ready files. */
export type StudyScope = { course_ids: string[]; lesson_ids: number[]; file_ids?: string[] };
/** What can be selected: the courses with lectures ready for study, and the student's ready files. */
export type Everything = { courses: readonly string[]; files: readonly string[] };
/** `null`: everything was cleared. It stays on this page (to the API an empty scope means all), so nothing can be asked until something is chosen. */
export type Selection = StudyScope | null;
/** The change would go over the API's own limits. */
export const FULL = "full";

export const ALL_COURSES: StudyScope = { course_ids: [], lesson_ids: [] };
const MAX_COURSES = 50;
const MAX_LESSONS = 200;
const MAX_FILES = 30;

export const filesOf = (scope: StudyScope): string[] => scope.file_ids ?? [];
export const isAllCourses = (scope: StudyScope) => scope.course_ids.length === 0 && scope.lesson_ids.length === 0 && filesOf(scope).length === 0;
export const hasCourse = (selection: Selection, courseId: string) => selection !== null && (isAllCourses(selection) || selection.course_ids.includes(courseId));
export const hasFile = (selection: Selection, fileId: string) => selection !== null && (isAllCourses(selection) || filesOf(selection).includes(fileId));
export const countOf = (scope: StudyScope) => scope.course_ids.length + scope.lesson_ids.length + filesOf(scope).length;

/**
 * The scope without files that are gone (deleted, or no longer listed). `null` when only such files were selected:
 * nothing is left to answer from, which must not read as "all". `files` unknown: the scope as it is.
 */
export function withoutMissing(scope: StudyScope, files: ReadonlySet<string> | null): Selection {
  const selected = filesOf(scope);
  if (files === null || selected.every((id) => files.has(id))) return scope;
  const next = { ...scope, file_ids: selected.filter((id) => files.has(id)) };
  return isAllCourses(next) ? null : next;
}

const searchable = (outline: StudyOutline | undefined): number[] =>
  (outline?.units ?? []).flatMap((unit) => unit.lessons.filter((lesson) => lesson.searchable).map((lesson) => lesson.lesson_id));

/** "All" written out, so that one course or file can be taken out of it. */
const spelled = (selection: Selection, all: Everything): StudyScope =>
  selection === null ? ALL_COURSES : isAllCourses(selection) ? { course_ids: [...all.courses], lesson_ids: [], file_ids: [...all.files] } : selection;

function settled(scope: StudyScope, all: Everything): Selection | typeof FULL {
  if (isAllCourses(scope)) return null;
  const files = filesOf(scope);
  if (all.courses.every((id) => scope.course_ids.includes(id)) && all.files.every((id) => files.includes(id))) return ALL_COURSES;
  return scope.course_ids.length <= MAX_COURSES && scope.lesson_ids.length <= MAX_LESSONS && files.length <= MAX_FILES ? scope : FULL;
}

/** Select or clear a whole course; `all` are the courses that can be selected. Its single lessons, when known, are dropped either way. */
export function toggleCourse(selection: Selection, courseId: string, all: Everything, outline?: StudyOutline): Selection | typeof FULL {
  const scope = spelled(selection, all);
  const own = new Set(searchable(outline));
  const lesson_ids = scope.lesson_ids.filter((id) => !own.has(id));
  const selected = scope.course_ids.includes(courseId);
  return settled({ ...scope, course_ids: selected ? scope.course_ids.filter((id) => id !== courseId) : [...scope.course_ids, courseId], lesson_ids }, all);
}

/** Select or clear one of the student's ready files. */
export function toggleFile(selection: Selection, fileId: string, all: Everything): Selection | typeof FULL {
  const scope = spelled(selection, all);
  const files = filesOf(scope);
  return settled({ ...scope, file_ids: files.includes(fileId) ? files.filter((id) => id !== fileId) : [...files, fileId] }, all);
}

/**
 * Select or clear one lesson. Clearing a lesson of a selected course keeps the course's other lessons, and
 * selecting the last missing one selects the course.
 */
export function toggleLesson(selection: Selection, outline: StudyOutline, lessonId: number, all: Everything): Selection | typeof FULL {
  const scope = spelled(selection, all);
  const own = searchable(outline);
  const ownSet = new Set(own);
  const others = scope.lesson_ids.filter((id) => !ownSet.has(id));
  const wholeCourse = scope.course_ids.includes(outline.course_id);
  const before = new Set(wholeCourse ? own : scope.lesson_ids.filter((id) => ownSet.has(id)));
  if (before.has(lessonId)) before.delete(lessonId);
  else before.add(lessonId);
  const courses = scope.course_ids.filter((id) => id !== outline.course_id);
  if (before.size === own.length) return settled({ ...scope, course_ids: [...courses, outline.course_id], lesson_ids: others }, all);
  return settled({ ...scope, course_ids: courses, lesson_ids: [...others, ...before] }, all);
}
