import { routes } from "@/config/routes";

import type { ResolvedItem } from "./contract";

type ItemCohort = NonNullable<ResolvedItem["cohorts"]>[number];

/** The saved cohort while it still sells, else a later one that does (the rule the account cart follows). */
export function cohortFor(item: ResolvedItem, savedId: string | null | undefined): ItemCohort | undefined {
  const saved = item.cohorts?.find((cohort) => cohort.cohortId === savedId);
  if (saved?.canEnroll) return saved;
  return item.cohorts
    ?.filter((cohort) => cohort.canEnroll && cohort.number > (saved?.number ?? 0))
    .sort((a, b) => b.number - a.number)[0];
}

/** The item as that cohort sells it: its own title, cover, price, dates and page. No cohort: nothing to buy. */
export function withCohort<T extends ResolvedItem>(item: T, cohort: ItemCohort | undefined): T {
  return {
    ...item,
    title: cohort?.title ?? item.title,
    image: cohort ? (cohort.image ?? null) : item.image,
    priceAmount: cohort?.priceAmount ?? item.priceAmount,
    href: cohort && item.slug ? routes.liveCohort(item.slug, cohort.number) : item.href,
    cohortId: cohort?.cohortId ?? null,
    cohortNumber: cohort?.number ?? null,
    cohortStartsAt: cohort?.startsAt ?? null,
    cohortEndsAt: cohort?.endsAt ?? null,
    collectsWhatsapp: cohort?.collectsWhatsapp ?? false,
    seatsAvailable: cohort ? cohort.seatsAvailable : 0,
    purchasable: item.purchasable && Boolean(cohort),
  };
}
