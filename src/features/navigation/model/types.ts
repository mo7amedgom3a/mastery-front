import type { Route } from "next";

import type { ProductType } from "@/features/search/model/params";

/** View models for the header's solutions menu; the API response is mapped in `mappers.ts`. */

export type MenuCategoryVM = {
  id: string;
  /** Search category code (`legacy-category-27`, `marketing/sales`). */
  slug: string;
  name: string;
  count: number;
};

export type MenuGroupVM = {
  type: ProductType;
  label: string;
  href: Route;
  count: number;
  categories: MenuCategoryVM[];
};

export type ExploreMenuVM = {
  groups: MenuGroupVM[];
  /**
   * Listed products per category code, from the search options the المجال filter shows. A field's
   * entry links to its search page, so it shows this count; missing when the options could not be read.
   */
  categoryCounts?: Readonly<Record<string, number>>;
  /** Live trainings that have not ended, soonest first; missing when they could not be read. */
  live?: ExploreLinkVM[];
  /** Blog categories with posts; missing when the blog could not be read. */
  blog?: ExploreLinkVM[];
  /** Featured experts first; missing when the directory could not be read. */
  experts?: ExploreLinkVM[];
  /** Practice labs (static registry). */
  labs?: ExploreLinkVM[];
};

/** One link in an «استكشف» column. */
export type ExploreLinkVM = {
  label: string;
  href: Route;
  count?: number;
};

/** One titled group of the «استكشف» menu: its links, then «عرض الكل» (`href`). */
export type ExploreColumnVM = {
  id: "courses" | "diplomas" | "live" | "consultations" | "labs" | "blog" | "experts";
  title: string;
  href: Route;
  badge?: string;
  links: ExploreLinkVM[];
};

/** One field across every product type, linking to all of its programs. */
export type SolutionsCategoryVM = {
  slug: string;
  name: string;
  href: Route;
  count: number;
};

export type SolutionsTypeVM = {
  type: ProductType;
  label: string;
  href: Route;
  /** Missing when the catalog could not be read. */
  count?: number;
};

export type SolutionsMenuVM = {
  /** Largest first. */
  categories: SolutionsCategoryVM[];
  types: SolutionsTypeVM[];
};
