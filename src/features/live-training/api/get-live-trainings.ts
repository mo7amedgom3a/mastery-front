import "server-only";

import { cache } from "react";

import { ApiError } from "@/lib/api/client";
import { getLiveDiploma, listLiveDiplomas } from "@/lib/api/live-diplomas";
import { cachedRead } from "@/lib/api/server-cache";

import { byLiveOrder, fromLiveDiploma, isOpen, offeredCohort, toListItem, toLiveTrainingDetailVM, toLiveTrainingVM } from "../model/mappers";
import type { LiveTrainingDetailDto, LiveTrainingDetailVM, LiveTrainingDto, LiveTrainingVM } from "../model/types";

/** Matches the `/live` pages' `revalidate`; refreshed on demand via the `live-trainings` tag, and with the
 * whole site via `catalog` (every admin write that changes the storefront expires it). */
const REVALIDATE_SECONDS = 300;
const read = cachedRead(REVALIDATE_SECONDS, ["live-trainings"]);

/** Every published live diploma as a storefront DTO (list fields + `details`). */
const getLiveTrainingDetailDtos = cache(async (): Promise<LiveTrainingDetailDto[]> => {
  const diplomas = await listLiveDiplomas(read);
  // Not `map(fromLiveDiploma)`: map's index would be read as a cohort number, and an old cohort's dates shown.
  return diplomas.map((diploma) => fromLiveDiploma(diploma));
});

/** Every published live diploma as list items: upcoming (soonest first), running, then ended. */
export const getLiveTrainingDtos = cache(async (): Promise<LiveTrainingDto[]> => {
  const all = await getLiveTrainingDetailDtos();
  return all.toSorted(byLiveOrder(Date.now())).map(toListItem);
});

/**
 * One training with its page content, by slug; null when unknown or unpublished (the API's 404).
 * Any other failure (timeout, 5xx, rate limit) throws: the page's `notFound()` would otherwise be
 * stored by ISR, and visitors would get a 404 for a live training until the next re-render.
 */
export const getLiveTrainingDetailDto = cache(async (slug: string, cohort?: number): Promise<LiveTrainingDetailDto | null> => {
  try {
    const diploma = await getLiveDiploma(slug, read, cohort);
    const offered = cohort ? undefined : offeredCohort(diploma);
    if (offered && diploma.page_cohort_id && offered.cohort_id !== diploma.page_cohort_id) {
      // The page's cohort is full or closed while another is on sale: show the page of the one people can join.
      return fromLiveDiploma(await getLiveDiploma(slug, read, offered.cohort_number));
    }
    return fromLiveDiploma(diploma, cohort);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
});

export async function getLiveTrainings(): Promise<LiveTrainingVM[]> {
  return (await getLiveTrainingDtos()).map(toLiveTrainingVM);
}

/** The trainings that have not ended, soonest first (the header menu). */
export async function getOpenLiveTrainings(): Promise<LiveTrainingVM[]> {
  const now = Date.now();
  return (await getLiveTrainingDtos()).filter((dto) => isOpen(dto, now)).map(toLiveTrainingVM);
}

/**
 * The landing spotlight carousel: diplomas that have not ended, featured ones first, each group in
 * live order (so the next one to start leads). An ended diploma never leads the landing page; only
 * when nothing is open does it fall back to the featured ones.
 */
export async function getFeaturedLiveTrainings(): Promise<LiveTrainingVM[]> {
  const now = Date.now();
  const all = (await getLiveTrainingDetailDtos()).toSorted(byLiveOrder(now));
  const open = all.filter((dto) => isOpen(dto, now));
  const chosen = open.length > 0
    ? [...open.filter((dto) => dto.featured), ...open.filter((dto) => !dto.featured)]
    : all.filter((dto) => dto.featured);
  return chosen.map(toListItem).map(toLiveTrainingVM);
}

/** `cohort`: that cohort's own page; null when it isn't listed. */
export async function getLiveTrainingDetail(slug: string, cohort?: number): Promise<LiveTrainingDetailVM | null> {
  const dto = await getLiveTrainingDetailDto(slug, cohort);
  return dto ? toLiveTrainingDetailVM(dto) : null;
}

/** Every published diploma slug (static params, sitemap). */
export async function getLiveTrainingSlugs(): Promise<string[]> {
  return (await getLiveTrainingDetailDtos()).map((dto) => dto.slug);
}
