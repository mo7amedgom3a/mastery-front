"use client";

import type { ReactNode } from "react";

import ScrollIndex from "@/components/kokonutui/scroll-index";

/**
 * The article's scroll rail (Kokonut UI scroll-index): one tick per section heading, a marker for
 * where the reader is, drag to scrub, hover or focus to see the section name.
 *
 * The blog's content scrolls inside GSAP ScrollSmoother (a transformed, overflow-hidden wrapper), so
 * a sticky rail cannot work there: the rail is rendered into the `.blog-theme` root instead, fixed
 * beside the reading column, and fades out above and below the article. It is hidden below `lg`,
 * where the inline المحتويات list does the job. Colours: `.article-index-rail` in blog.css.
 */
export function ArticleIndex({ children }: { children: ReactNode }) {
  return (
    <ScrollIndex
      scroller="window"
      // Only the article's own headings (they carry anchor ids); block headlines are skipped.
      selector="h2[id], h3[id]"
      label="أقسام المقال"
      // Headings land under the fixed blog header (84px) when jumped to.
      offset={96}
      railContainer={() => document.querySelector<HTMLElement>(".blog-theme")}
      // 72px on the start side balances the 24px gap + 48px rail column, so the text stays centred
      // under the article header; the fixed rail sits over that rail column (50% − 872/2).
      className="article-index max-lg:grid-cols-1 lg:mx-auto lg:max-w-[872px]"
      railClassName="article-index-rail fixed top-1/2 left-[calc(50%-436px)] z-30 -translate-y-1/2 transition-opacity duration-300 data-[outside]:pointer-events-none data-[outside]:opacity-0 max-lg:hidden"
    >
      <div className="lg:ps-[72px]">{children}</div>
    </ScrollIndex>
  );
}
