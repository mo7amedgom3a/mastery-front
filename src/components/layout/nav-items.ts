import type { LucideIcon } from "lucide-react";
import type { Route } from "next";

import { routes } from "@/config/routes";

export type NavLink = {
  label: string;
  href: Route;
  description?: string;
  icon?: LucideIcon;
};

export type NavColumn = {
  title: string;
  /** Muted line under the column title (mega-menu layout). */
  subtitle?: string;
  /** `list` renders icon rows with hairline dividers; `cards` (default) renders the compact cards. */
  variant?: "cards" | "list";
  links: readonly NavLink[];
};

/** The Jisr-style media column at the inline end of a mega menu: a highlight card plus link groups. */
export type NavFeaturePanel = {
  title: string;
  body?: string;
  stats?: readonly { value: string; label: string }[];
  primary?: NavLink;
  groups: readonly { title: string; links: readonly NavLink[] }[];
};

/**
 * One header item. `catalog` builds its panel from the catalog menu data; `panel` is static.
 * Desktop and the drawer both render this list, so a new item is one entry here.
 */
export type NavEntry =
  | { kind: "link"; label: string; href: Route }
  | { kind: "catalog"; id: string; label: string; paths: readonly string[] }
  | {
      kind: "panel";
      id: string;
      label: string;
      columns: readonly NavColumn[];
      feature?: NavFeaturePanel;
    };

export const navEntries: readonly NavEntry[] = [
  {
    kind: "catalog",
    id: "explore",
    label: "استكشف",
    paths: ["/search", "/courses", "/diplomas", "/live", "/consultations", "/labs", "/blog", "/experts"],
  },
  { kind: "link", label: "اشترك", href: routes.subscriptions },
  { kind: "link", label: "درب فريقك", href: routes.businessB2b },
  // Trainers who want to join look for it in the main bar, not under a menu (BUG-025).
  { kind: "link", label: "انضم كمدرب", href: routes.trainers },
];

/** The drawer has room for a search entry; the desktop bar shows it as an icon instead. */
export const mobileSearchLink = { label: "البحث", href: routes.search } as const;

function isOnPath(pathname: string, path: string): boolean {
  return pathname === path || pathname.startsWith(`${path}/`);
}

/** Whether the current page belongs to this header item, for its active state. */
export function isNavEntryActive(entry: NavEntry, pathname: string): boolean {
  switch (entry.kind) {
    case "link":
      return isOnPath(pathname, entry.href);
    case "catalog":
      return entry.paths.some((path) => isOnPath(pathname, path));
    case "panel":
      return entry.columns.some((column) => column.links.some((link) => isOnPath(pathname, link.href)));
  }
}
