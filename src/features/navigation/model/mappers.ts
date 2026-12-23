import type { Route } from "next";

import { PRODUCT_TYPES, type ProductType } from "@/features/search/model/params";
import { routes } from "@/config/routes";
import type { CatalogMenuResponse } from "@/lib/api/catalog";

import type {
  ExploreColumnVM,
  ExploreLinkVM,
  ExploreMenuVM,
  MenuCategoryVM,
  MenuGroupVM,
  SolutionsCategoryVM,
  SolutionsMenuVM,
} from "./types";

type MenuGroupDto = NonNullable<CatalogMenuResponse["groups"]>[number];
type MenuCategoryDto = NonNullable<MenuGroupDto["categories"]>[number];

/** The listed product types, in menu order. */
const GROUP_ORDER = PRODUCT_TYPES;

const GROUP_LABELS: Record<ProductType, string> = {
  course: "الدورات",
  diploma: "الدبلومات",
  package: "الباقات",
  consultation: "الاستشارات",
};

const GROUP_HREFS: Record<ProductType, Route> = {
  course: routes.courses,
  diploma: routes.diplomas,
  package: routes.packages,
  consultation: routes.consultations,
};

function isProductType(value: string): value is ProductType {
  return (GROUP_ORDER as readonly string[]).includes(value);
}

function mapCategory(dto: MenuCategoryDto): MenuCategoryVM {
  return {
    id: dto.category_id,
    slug: dto.slug,
    name: dto.name.trim(),
    count: dto.product_count,
  };
}

function mapGroup(dto: MenuGroupDto): MenuGroupVM | null {
  const type = dto.product_type;
  if (!isProductType(type) || dto.count <= 0) {
    return null;
  }
  return {
    type,
    label: GROUP_LABELS[type],
    href: GROUP_HREFS[type],
    count: dto.count,
    categories: (dto.categories ?? []).map(mapCategory),
  };
}

export function mapExploreMenu(response: CatalogMenuResponse): ExploreMenuVM {
  const groups = (response.groups ?? [])
    .map(mapGroup)
    .filter((group): group is MenuGroupVM => group !== null)
    .sort((a, b) => GROUP_ORDER.indexOf(a.type) - GROUP_ORDER.indexOf(b.type));
  return { groups };
}

/**
 * The catalog by field and by product type. The same field appears under each product type, so it
 * is merged into one entry here. Without catalog data (a failed read) the product types still have
 * their listings.
 */
export function mapSolutionsMenu(
  groups: readonly MenuGroupVM[],
  searchCounts?: Readonly<Record<string, number>>,
): SolutionsMenuVM {
  const categories = new Map<string, SolutionsCategoryVM>();
  for (const group of groups) {
    for (const { slug, name, count } of group.categories) {
      const existing = categories.get(slug);
      categories.set(slug, {
        slug,
        name,
        href: routes.searchCategory(slug),
        count: (existing?.count ?? 0) + count,
      });
    }
  }
  // The field links to its search page, which also lists bundles and hides inactive diplomas: show
  // the count that page and its المجال filter show (BUG-003). The per-type sum is the fallback.
  if (searchCounts && Object.keys(searchCounts).length > 0) {
    for (const [slug, category] of categories) {
      const count = searchCounts[slug.toLowerCase()];
      if (count !== undefined) categories.set(slug, { ...category, count });
    }
  }
  return {
    categories: [...categories.values()].sort((a, b) => b.count - a.count),
    types:
      groups.length > 0
        ? groups.map(({ type, label, href, count }) => ({ type, label, href, count }))
        : GROUP_ORDER.map((type) => ({ type, label: GROUP_LABELS[type], href: GROUP_HREFS[type] })),
  };
}

/** Fields of one product type, largest first, each linking to that type inside the field. */
function typeFields(
  groups: readonly MenuGroupVM[],
  type: "course" | "diploma" | "consultation",
  limit: number,
): ExploreLinkVM[] {
  const group = groups.find((item) => item.type === type);
  return (group?.categories ?? [])
    .filter((category) => category.count > 0)
    .toSorted((a, b) => b.count - a.count)
    .slice(0, limit)
    .map((category) => ({ label: category.name, href: routes.categoryOf(type, category.slug), count: category.count }));
}

/** Their listing pages work without the menu data. */
const ALWAYS_SHOWN: ReadonlySet<ExploreColumnVM["id"]> = new Set(["courses", "diplomas", "live", "consultations"]);

/**
 * The «استكشف» menu, Coursera-style: one titled group per kind of content, each with its own fields
 * or items and a «عرض الكل» link. The product types and the live trainings always show;
 * the other groups only when they have links.
 */
export function mapExploreColumns(menu: ExploreMenuVM | null): ExploreColumnVM[] {
  const groups = menu?.groups ?? [];
  const columns: ExploreColumnVM[] = [
    { id: "courses", title: "الدورات", href: routes.courses, links: typeFields(groups, "course", 10) },
    { id: "diplomas", title: "الدبلومات", href: routes.diplomas, links: typeFields(groups, "diploma", 10) },
    { id: "live", title: "دورات البث المباشر", href: routes.live, links: menu?.live ?? [] },
    { id: "consultations", title: "الاستشارات", href: routes.consultations, links: typeFields(groups, "consultation", 6) },
    { id: "labs", title: "المختبرات العملية بالمحاكاة", href: routes.labs, badge: "جديد", links: menu?.labs ?? [] },
    { id: "blog", title: "المدونة", href: routes.blog, links: menu?.blog ?? [] },
    { id: "experts", title: "الخبراء", href: routes.experts, links: menu?.experts ?? [] },
  ];
  return columns.filter((column) => column.links.length > 0 || ALWAYS_SHOWN.has(column.id));
}
