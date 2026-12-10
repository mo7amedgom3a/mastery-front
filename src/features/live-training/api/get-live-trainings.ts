import "server-only";

import { cache } from "react";

import { getLiveDiploma, listLiveDiplomas } from "@/lib/api/live-diplomas";

import { byLiveOrder, fromLiveDiploma, isOpen, toListItem, toLiveTrainingDetailVM, toLiveTrainingVM } from "../model/mappers";
import type { LiveTrainingDetailDto, LiveTrainingDetailVM, LiveTrainingDto, LiveTrainingVM } from "../model/types";

/** Matches the `/live` pages' `revalidate`; refreshed on demand via the `live-trainings` tag. */
const REVALIDATE_SECONDS = 300;
const TAGS = ["live-trainings"];
const read = { next: { revalidate: REVALIDATE_SECONDS, tags: TAGS } } as const;

/** Every published live diploma as a storefront DTO (list fields + `details`). */
const getLiveTrainingDetailDtos = cache(async (): Promise<LiveTrainingDetailDto[]> => {
  const diplomas = await listLiveDiplomas(read);
  return diplomas.map(fromLiveDiploma);
});

/** Every published live diploma as list items: upcoming (soonest first), running, then ended. */
export const getLiveTrainingDtos = cache(async (): Promise<LiveTrainingDto[]> => {
  const all = await getLiveTrainingDetailDtos();
  return all.toSorted(byLiveOrder(Date.now())).map(toListItem);
});

/** One training with its page content, by slug; null when unknown or unpublished. */
export const getLiveTrainingDetailDto = cache(async (slug: string): Promise<LiveTrainingDetailDto | null> => {
  try {
    const diploma = await getLiveDiploma(slug, read);
    return fromLiveDiploma(diploma);
  } catch {
    return null;
  }
});

export async function getLiveTrainings(): Promise<LiveTrainingVM[]> {
  return (await getLiveTrainingDtos()).map(toLiveTrainingVM);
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

export async function getLiveTrainingDetail(slug: string): Promise<LiveTrainingDetailVM | null> {
  const dto = await getLiveTrainingDetailDto(slug);
  return dto ? toLiveTrainingDetailVM(dto) : null;
}

/** Every published diploma slug (static params, sitemap). */
export async function getLiveTrainingSlugs(): Promise<string[]> {
  return (await getLiveTrainingDetailDtos()).map((dto) => dto.slug);
}
