import "server-only";

import { cache } from "react";

import type { Route } from "next";

import { routes } from "@/config/routes";
import { getCatalogMenu } from "@/lib/api/catalog";
import { cachedRead, valueOf } from "@/lib/api/server-cache";
import { getBlogCategories } from "@/features/blog/api/get-blog-categories";
import { getExpertCards } from "@/features/experts-directory/api/get-expert-cards";
import { labs } from "@/features/labs/model/catalog";
import { getOpenLiveTrainings } from "@/features/live-training/api/get-live-trainings";
import { getSearchCatalog } from "@/features/search/api/get-search-page";

import { mapExploreMenu } from "../model/mappers";
import type { ExploreLinkVM, ExploreMenuVM } from "../model/types";

/** Items listed under البث المباشر / المختبرات / المدونة / الخبراء; each group also has «عرض الكل». */
const LIVE_SHOWN = 4;
const LABS_SHOWN = 5;
const BLOG_SHOWN = 6;
const EXPERTS_SHOWN = 5;

/** The header menu changes with the catalog, not with every deploy: a slow revalidate is enough. */
const MENU_REVALIDATE_SECONDS = 600;
const read = cachedRead(MENU_REVALIDATE_SECONDS, []);

/**
 * The explore menu's data, read once per request (the desktop and mobile menus share it) and
 * cached with the rest of the catalog. A failed read returns null so the header still renders.
 */
export const getExploreMenu = cache(async (): Promise<ExploreMenuVM | null> => {
  // Only the labs list is static; the others are cached reads, and one failing only hides its group.
  const labLinks: ExploreLinkVM[] = labs.slice(0, LABS_SHOWN).map((lab) => ({ label: lab.title, href: routes.lab(lab.slug) }));
  const [blogResult, expertsResult, liveResult] = await Promise.allSettled([getBlogCategories(), getExpertCards(), getOpenLiveTrainings()]);
  const blog = valueOf(blogResult, "menu blog categories")
    ?.filter((category) => category.post_count > 0)
    .toSorted((a, b) => a.sort_order - b.sort_order)
    .slice(0, BLOG_SHOWN)
    .map((category) => ({
      label: category.name,
      href: `${routes.blog}?category=${encodeURIComponent(category.slug)}` as Route,
      count: category.post_count,
    }));
  const experts = valueOf(expertsResult, "menu experts")
    ?.slice(0, EXPERTS_SHOWN)
    .map((expert) => ({ label: expert.name, href: expert.href }));
  const live = valueOf(liveResult, "menu live trainings")
    ?.slice(0, LIVE_SHOWN)
    .map((training) => ({ label: training.title, href: training.href }));
  const extras = { labs: labLinks, ...(live ? { live } : {}), ...(blog ? { blog } : {}), ...(experts ? { experts } : {}) };

  try {
    // The header shows no products; 1 is the lowest value the API accepts. The search options are
    // the same cached read the search page uses, so a field shows the count its page lists.
    const [response, catalog] = await Promise.all([getCatalogMenu({ per_category: 1 }, read), getSearchCatalog()]);
    return { ...mapExploreMenu(response), categoryCounts: catalog.categoryCounts, ...extras };
  } catch (error) {
    console.error("[menu] catalog menu request failed", error);
    return { groups: [], ...extras };
  }
});
