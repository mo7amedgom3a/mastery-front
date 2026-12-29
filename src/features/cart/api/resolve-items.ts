import "server-only";

import { getConsultationIndex } from "@/features/consultation-detail/api/get-consultation-index";
import { consultationCard } from "@/features/consultation-detail/model/mappers";
import {
  isPublishable,
  positiveOrNull,
  priceAmounts,
  type CourseDto,
  type PackageDto,
} from "@/features/landing/model/mappers";
import { getCatalogIndex } from "@/features/product-detail/api/get-catalog-index";
import { courseCard, packageCard } from "@/features/product-detail/model/mappers";
import type { RailCardVM } from "@/features/product-detail/model/types";
import { isUndated } from "@/features/live-training/model/enrollment-window";
import { getInstructorNames } from "@/lib/api/instructor-names";
import { getLiveDiploma } from "@/lib/api/live-diplomas";
import { routes } from "@/config/routes";
import { cachedRead, valueOf } from "@/lib/api/server-cache";
import { toPricing } from "@/lib/pricing";
import { parseShopKey, type ResolveItemsResponse, type ResolvedItem } from "@/lib/shop/contract";

/** Same freshness as the catalog index the prices come from. */
const REVALIDATE_SECONDS = 300;
/** A wishlist or cart larger than this is not a real one. */
export const MAX_RESOLVE_KEYS = 100;

function toResolved(
  key: string,
  card: RailCardVM,
  available: boolean,
  amounts: { current: number | null; original: number | null },
): ResolvedItem {
  // Same rule as the cards (`toPricing`): only an explicit zero is free; no price stays unknown.
  const { free } = toPricing(amounts.current, amounts.original);
  const priceAmount = positiveOrNull(amounts.current);
  return {
    key,
    kind: card.kind,
    id: card.id,
    title: card.title,
    image: card.image,
    href: card.href,
    tag: card.tag,
    instructor: card.instructor,
    duration: card.duration,
    courseCount: card.courseCount,
    available,
    free,
    priceAmount,
    // Only a running offer has an "original": the base price it undercuts.
    originalAmount: priceAmount !== null && amounts.original !== null && amounts.original > priceAmount ? amounts.original : null,
    purchasable: available && !free && card.kind !== "consultation" && priceAmount !== null,
  };
}

/**
 * The catalog's current view of saved or carted items: title, artwork, link, and above all the
 * price that applies now (the offer price while an offer runs). Courses, diplomas and consultations
 * come from the cached catalog indexes every page already shares; * its card, which carries the current B2C price.
 *
 * Throws when the catalog can't be read: an unreachable API must not look like "these items no
 * longer exist" (the pages would tell the visitor their cart is gone).
 *
 * TODO(api): the B2C cart and wishlist endpoints will return priced items directly.
 */
export async function resolveItems(keys: readonly string[]): Promise<ResolveItemsResponse> {
  const wanted = [...new Set(keys)].slice(0, MAX_RESOLVE_KEYS).flatMap((key) => {
    const parsed = parseShopKey(key);
    return parsed ? [{ key, ...parsed }] : [];
  });
  const missing = new Set(keys.filter((key) => !wanted.some((entry) => entry.key === key)));

  const needs = (...kinds: string[]) => wanted.some((entry) => kinds.includes(entry.kind));
  const read = cachedRead(REVALIDATE_SECONDS, ["catalog-index"]);

  const [catalogResult, consultationsResult, instructorsResult] = await Promise.allSettled([
    needs("course", "diploma", "package") ? getCatalogIndex() : null,
    needs("consultation") ? getConsultationIndex() : null,
    needs("course", "diploma") ? getInstructorNames(read) : null,
  ]);
  const catalog = valueOf(catalogResult, "catalog index");
  const consultations = valueOf(consultationsResult, "consultation index");
  if ((needs("course", "diploma", "package") && !catalog) || (needs("consultation") && !consultations)) {
    throw new Error("catalog unavailable");
  }
  const instructors = valueOf(instructorsResult, "instructor names") ?? undefined;
  const liveSlugs = wanted.filter((entry) => entry.kind === "live_diploma").map((entry) => entry.key.slice("live_diploma:".length));
  const liveDiplomas = new Map(await Promise.all(liveSlugs.map(async (slug) =>
    [slug, await getLiveDiploma(slug, { cache: "no-store" })] as const,
  )));
  const items: ResolvedItem[] = [];
  for (const { key, kind, id } of wanted) {
    if (kind === "live_diploma") {
      const slug = key.slice("live_diploma:".length);
      const diploma = liveDiplomas.get(slug);
      if (diploma) {
        const cohort = [...(diploma.cohorts ?? [])].filter((c) => c.can_enroll)
          .sort((a, b) => b.cohort_number - a.cohort_number)[0];
        const amount = Number(cohort?.price_usd ?? diploma.price_usd);
        items.push({ key, kind, id, slug, title: cohort?.page_title ?? diploma.title,
          image: (cohort ? cohort.image_url : diploma.image_url) ?? null,
          href: routes.liveTraining(slug), tag: "دبلوم مباشر", instructor: null, duration: null,
          courseCount: null, available: diploma.status === "published", free: amount === 0,
          priceAmount: Number.isFinite(amount) ? amount : null, originalAmount: null,
          purchasable: diploma.status === "published" && Boolean(cohort) && amount > 0,
          cohortId: cohort?.cohort_id ?? null, cohortNumber: cohort?.cohort_number ?? null,
          cohortStartsAt: isUndated(cohort) ? null : (cohort?.starts_at ?? null), cohortEndsAt: isUndated(cohort) ? null : (cohort?.ends_at ?? null),
          collectsWhatsapp: cohort?.collects_whatsapp ?? false,
          seatsAvailable: cohort ? cohort.seats_available : 0,
          cohorts: (diploma.cohorts ?? []).map((c) => ({ cohortId: c.cohort_id, number: c.cohort_number,
            startsAt: isUndated(c) ? null : c.starts_at, endsAt: isUndated(c) ? null : c.ends_at, collectsWhatsapp: c.collects_whatsapp, seatsAvailable: c.seats_available,
            canEnroll: c.can_enroll, title: c.page_title ?? null, image: c.image_url ?? null,
            priceAmount: c.price_usd == null ? null : Number(c.price_usd) })) });
        continue;
      }
    } else if (kind === "consultation") {
      const dto = consultations?.get(String(id));
      if (dto) {
        items.push(toResolved(key, consultationCard(dto), isPublishable(dto), { current: dto.price ?? null, original: null }));
        continue;
      }
    } else if (kind === "package") {
      const dto: PackageDto | undefined = catalog?.packages.get(`package:${id}`);
      if (dto) {
        items.push(toResolved(key, packageCard(dto), isPublishable(dto), priceAmounts(dto)));
        continue;
      }
    } else {
      // Courses and diplomas share one id space; a saved key may carry the kind the item had then.
      const dto: CourseDto | undefined = catalog?.courses.get(`course:${id}`) ?? catalog?.courses.get(`diploma:${id}`);
      if (dto) {
        items.push(toResolved(key, courseCard(dto, instructors), isPublishable(dto), priceAmounts(dto)));
        continue;
      }
      // Not published (an old cohort or an archived course): not purchasable, reported as gone.
      missing.add(key);
      continue;
    }
    missing.add(key);
  }

  return { items, missing: [...missing] };
}
