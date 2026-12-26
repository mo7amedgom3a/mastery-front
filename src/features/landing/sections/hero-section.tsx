import type { Route } from "next";
import type { CSSProperties } from "react";

import { VerticalMarqueeGrid } from "@/components/motion/vertical-marquee-grid";
import { brandBg } from "@/components/ui/brand-colors";
import { ButtonLink } from "@/components/ui/button";
import { ContinueLearningCta } from "@/features/landing/components/continue-learning-cta";
import { cn } from "@/lib/cn";

import { heroCopy } from "../content/copy";
import { heroPortraits, type HeroPortrait } from "../content/experts";

const COLUMN_COUNT = 3;

/**
 * Deals the line-up round-robin, so every portrait lives in exactly one column: the same person
 * never scrolls past in two columns at once. Each column still loops its own share (the marquee
 * repeats a track below itself), and four or more ~300 px tiles per column are taller than the
 * hero, so a column never shows one person twice either.
 */
function buildColumns(items: readonly HeroPortrait[], count: number): HeroPortrait[][] {
  const columns: HeroPortrait[][] = Array.from({ length: count }, () => []);
  items.forEach((item, index) => columns[index % count].push(item));
  return columns;
}

const columns = buildColumns(heroPortraits, COLUMN_COUNT);

/**
 * Cinematic hero: headline + CTA pair over an infinite vertical grid of expert portraits.
 *
 * The portraits are a decorative backdrop, not content. They use pre-sized local WebP files (under
 * 100 KB for the whole line-up) painted by a pseudo-element, and phones don't show them at all:
 * the lead paragraph is the page's LCP, not a portrait behind it. The old
 * implementation downloaded 54 eager 500–800 KB PNGs from the legacy host, which is what made
 * mobile LCP 5.5 s.
 */
export function HeroSection({ plusHref = heroCopy.secondary.href }: { plusHref?: Route }) {
  return (
    <section aria-labelledby="hero-title" data-landing-surface="alt" className="relative isolate overflow-hidden bg-surface-alt">
      {/* Wide screens only: the full-height collage beside the copy. It starts at the page gutter like
          the header and every other section (BUG-013). Phones show no faces behind the headline: a
          faded collage under the text read as a mistake (BUG-001). */}
      <div
        style={{ "--hero-gutter": "max(var(--space-6), calc((100% - var(--container)) / 2))" } as CSSProperties}
        className="absolute inset-y-0 end-(--hero-gutter) -z-10 w-[calc(48%-var(--hero-gutter))] max-md:hidden"
      >
        <VerticalMarqueeGrid
          columns={columns}
          getKey={(expert) => expert.id}
          duration={70}
          renderItem={(expert) => (
            <div
              className={cn(
                "vmarquee__portrait relative aspect-[600/811] overflow-hidden rounded-panel",
                brandBg[expert.color],
              )}
              style={{ "--portrait": `url("${expert.imageSmall}")` } as CSSProperties}
            />
          )}
        />
      </div>

      {/* From tablets up, fills the screen under the header and never more: type, gaps and padding
          scale with the viewport height, so the tag, headline, lead and both CTAs show together. Phones
          hug the content, so the CTAs don't land under the floating advisor button (BUG-001). */}
      <div className="ma-container flex items-center py-[clamp(2.5rem,6svh,6rem)] md:min-h-[min(calc(100svh-var(--header-h)),64rem)]">
        {/* Text column stops well short of the marquee (48% from the inline end) for breathing room. */}
        <div className="flex max-w-[34rem] flex-col items-start md:w-[44%]">
          <span className="ma-tag ma-tag--soft">{heroCopy.kicker}</span>
          <h1 id="hero-title" className="t-hero m-0 mt-6 short:mt-4">
            {heroCopy.title}
          </h1>
          <p className="t-lead m-0 mt-8 max-w-[32rem] text-fg short:mt-5">{heroCopy.lead}</p>
          {/* Signed-in learners get a way straight back into their last program in place of the
              visitor buttons, so the hero keeps its height. */}
          <ContinueLearningCta>
            <div className="ma-cluster mt-10 w-full short:mt-6 max-sm:flex-col max-sm:items-stretch">
              <ButtonLink href={heroCopy.primary.href} variant="primary" size="lg">
                {heroCopy.primary.label}
              </ButtonLink>
              {/* The pricing cards' animated glow, on a button (styles/subscriptions.css). */}
              <span className="ma-plan-glow ma-plan-glow--btn">
                <ButtonLink href={plusHref} variant="secondary" size="lg" className="flex-1">
                  {heroCopy.secondary.label}
                </ButtonLink>
              </span>
            </div>
          </ContinueLearningCta>
        </div>
      </div>
    </section>
  );
}
