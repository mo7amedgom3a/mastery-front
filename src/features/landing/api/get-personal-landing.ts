import "server-only";

import { getCatalogIndex } from "@/features/product-detail/api/get-catalog-index";
import { getInstructorNames } from "@/lib/api/instructor-names";
import { getLandingRows } from "@/lib/api/recommendations";
import { cachedRead } from "@/lib/api/server-cache";

import { isPublishable, mapCourse } from "../model/mappers";
import { toRowOrders } from "../model/order";
import type { PersonalLanding } from "../model/types";

/** Courses sent along: the row's six, and some for the category chips. */
const COURSES = 12;
const ACCESS_COOKIE = "b2c_access_token";

const read = cachedRead(300, ["landing"]);

/** This visitor's order of the landing rows, or null when nothing is known about them (the page keeps its own order). */
export async function getPersonalLanding(visitor: { fingerprint: string | null; accessToken: string | null }): Promise<PersonalLanding | null> {
  // Never without either: the API would answer for this server's address, which is every visitor's at once.
  if (!visitor.fingerprint && !visitor.accessToken) return null;
  const response = await getLandingRows(
    { personalize: true },
    {
      cache: "no-store",
      ...(visitor.fingerprint ? { context: { clientFingerprint: visitor.fingerprint } } : {}),
      ...(visitor.accessToken ? { headers: { cookie: `${ACCESS_COOKIE}=${visitor.accessToken}` } } : {}),
    },
  );
  if (!response.personalized) return null;

  const rows = toRowOrders(response);
  if (!rows.courses?.personalCount) return { rows, courses: [] };
  const [catalog, instructors] = await Promise.all([getCatalogIndex(), getInstructorNames(read).catch(() => undefined)]);
  const courses = rows.courses.slugs
    .map((slug) => catalog.courses.get(slug.replace("-", ":")))
    .filter((dto) => dto !== undefined && isPublishable(dto))
    .slice(0, COURSES)
    .map((dto) => mapCourse(dto!, [], instructors));
  return { rows, courses };
}
