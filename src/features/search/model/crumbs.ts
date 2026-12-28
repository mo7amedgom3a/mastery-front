import type { Crumb } from "@/components/ui/breadcrumbs";
import { routes } from "@/config/routes";

import { typeLabel } from "../content/copy";
import { emptySearchState, searchHref, type SearchState } from "./params";

/** الرئيسية › the product type › this list. One trail for the page and its JSON-LD. */
export function searchCrumbs(state: SearchState, heading: string): Crumb[] {
  const home: Crumb = { name: "الرئيسية", href: routes.home };
  const typeHref = searchHref({ ...emptySearchState, type: state.type });
  const type: Crumb = { name: typeLabel[state.type].definite, href: typeHref };
  const href = searchHref({ ...state, page: 1 });
  return href === typeHref ? [home, type] : [home, type, { name: heading, href }];
}
