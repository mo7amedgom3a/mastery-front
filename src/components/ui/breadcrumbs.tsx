import { ChevronLeft } from "lucide-react";
import type { Route } from "next";
import { Fragment } from "react";

import { AppLink } from "@/components/ui/app-link";
import { cn } from "@/lib/cn";

export type Crumb = { name: string; href: Route };

/**
 * The visible trail at the top of a public page. The last entry is the page itself, so it is text.
 * Keep it the same as the page's BreadcrumbList JSON-LD: Google compares the two.
 */
export function Breadcrumbs({ items, className }: { items: readonly Crumb[]; className?: string }) {
  return (
    <nav aria-label="مسار التصفح" className={className}>
      <ol className="m-0 flex list-none flex-wrap items-center gap-1 p-0 text-sm text-fg-muted">
        {items.map((item, index) => {
          const current = index === items.length - 1;
          return (
            <Fragment key={item.href}>
              {index > 0 ? (
                <li aria-hidden="true">
                  <ChevronLeft className="size-4" />
                </li>
              ) : null}
              <li aria-current={current ? "page" : undefined} className={cn(current && "line-clamp-1 max-w-[40ch] text-fg")}>
                {current ? (
                  item.name
                ) : (
                  <AppLink href={item.href} className="text-fg-muted no-underline hover:text-fg">
                    {item.name}
                  </AppLink>
                )}
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
