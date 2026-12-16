import type { StudyOutline } from "@/lib/api/study";

/** What the student chose to study from: whole courses plus single lessons. Both empty = all their courses. */
export type StudyScope = { course_ids: string[]; lesson_ids: number[] };

export const ALL_COURSES: StudyScope = { course_ids: [], lesson_ids: [] };
/** The API's own limits on a selection. */
const MAX_COURSES = 50;
const MAX_LESSONS = 200;

export const isAllCourses = (scope: StudyScope) => scope.course_ids.length === 0 && scope.lesson_ids.length === 0;

const within = (scope: StudyScope): StudyScope | null =>
  scope.course_ids.length <= MAX_COURSES && scope.lesson_ids.length <= MAX_LESSONS ? scope : null;

const searchable = (outline: StudyOutline | undefined): number[] =>
  (outline?.units ?? []).flatMap((unit) => unit.lessons.filter((lesson) => lesson.searchable).map((lesson) => lesson.lesson_id));

/** Select or clear a whole course. Its single lessons, when known, are dropped either way. Null: over the limit. */
export function toggleCourse(scope: StudyScope, courseId: string, outline?: StudyOutline): StudyScope | null {
  const own = new Set(searchable(outline));
  const lesson_ids = scope.lesson_ids.filter((id) => !own.has(id));
  const selected = scope.course_ids.includes(courseId);
  return within({ course_ids: selected ? scope.course_ids.filter((id) => id !== courseId) : [...scope.course_ids, courseId], lesson_ids });
}

/**
 * Select or clear one lesson. Clearing a lesson of a selected course keeps the course's other lessons, and
 * selecting the last missing one selects the course. Null: over the limit.
 */
export function toggleLesson(scope: StudyScope, outline: StudyOutline, lessonId: number): StudyScope | null {
  const own = searchable(outline);
  const ownSet = new Set(own);
  const others = scope.lesson_ids.filter((id) => !ownSet.has(id));
  const wholeCourse = scope.course_ids.includes(outline.course_id);
  const before = new Set(wholeCourse ? own : scope.lesson_ids.filter((id) => ownSet.has(id)));
  if (before.has(lessonId)) before.delete(lessonId);
  else before.add(lessonId);
  const courses = scope.course_ids.filter((id) => id !== outline.course_id);
  if (before.size === own.length) return within({ course_ids: [...courses, outline.course_id], lesson_ids: others });
  return within({ course_ids: courses, lesson_ids: [...others, ...before] });
}
