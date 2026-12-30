import { Award, CalendarDays, Clock, MonitorPlay } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";

import { brandBg } from "@/components/ui/brand-colors";
import { ButtonLink } from "@/components/ui/button";
import { AutoPrice } from "@/features/promotions/components/auto-price";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

import { OutlineWord } from "../components/outline-word";
import { TrailerButton } from "../components/trailer-button";
import { spotlightCopy } from "../content/copy";
import type { LiveTheme } from "../model/trainer-theme";
import type { LiveTrainingVM } from "../model/types";

type SpotlightProps = {
  training: LiveTrainingVM | null;
  /**
   * `landing`: an h2 slide of the landing carousel whose primary CTA opens the training's page. Every slide has
   * the same rows (title and subtitle of two lines at most, one-line facts, actions at the foot), so the
   * carousel keeps one height whatever the training's texts are. `detail`: the page's own
   * hero (h1); the booking card beside the content carries the primary CTA, so this one has none.
   * `card`: one card of the `/live` scroll stack: h2, primary CTA, compact enough to fit a viewport,
   * and the cover art stands in when the training has no trainer cutout.
   */
  variant?: "landing" | "detail" | "card";
  /** Extra actions beside the trailer button (e.g. the brochure on the detail page). */
  actions?: ReactNode;
  /** Under the actions, across the text column (the detail page's "ask the advisor"). */
  footer?: ReactNode;
  /** The heading element id; unique per slide when several spotlights share a page. */
  titleId?: string;
  /**
   * The trainer palette (card and detail variants). Its CSS variables are set by the caller (the
   * card, or the detail page's `<main>`); here it switches the tag, accent text and stage field
   * from the brand colour to the palette.
   */
  theme?: LiveTheme | null;
};

/**
 * The cinematic spotlight's inner content (black band, trainer cutout, poster type). Shared by the
 * single `LiveSpotlight` and the landing `LiveSpotlightCarousel`; client-safe (no server-only APIs).
 */
export function SpotlightInner({ training, variant = "landing", actions, footer, titleId = "live-spotlight-title", theme = null }: SpotlightProps) {
  if (!training) return null;
  const isLanding = variant === "landing";
  const isCard = variant === "card";
  const Heading = isLanding || isCard ? "h2" : "h1";
  const themed = theme !== null;
  const accentText = themed ? "text-[var(--theme-accent)]" : "text-coral";

  const facts = [
    { icon: CalendarDays, label: training.sessions ? `${training.dateRange} · ${training.sessions}` : training.dateRange },
    { icon: Clock, label: training.sessionTime },
    { icon: MonitorPlay, label: training.location },
    ...(training.certificate ? [{ icon: Award, label: training.certificate }] : []),
  ];

  return (
    <div
      className={cn(
        "grid items-end",
        isCard
          ? "mx-auto w-full max-w-[calc(var(--container)+5rem)] gap-6 px-5 pt-6 sm:px-8 sm:pt-10 md:min-h-[min(54rem,calc(100svh-var(--header-h)-5rem))] md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] md:gap-10 md:ps-10 md:pe-16 md:pt-16"
          : isLanding
            ? // No padding on the container itself: it is content-box, and must stay exactly as tall as its slide.
              "ma-container h-full gap-6 max-md:grid-rows-[auto_1fr] md:min-h-[clamp(30rem,calc(100svh-var(--header-h)-10rem),36rem)] md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:gap-12"
            : "ma-container gap-10 pt-[clamp(2rem,6svh,5rem)] md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:gap-x-12 md:gap-y-0",
      )}
    >
      <div
        className={cn(
          "flex flex-col items-start",
          isCard ? "pb-8 sm:pb-10 md:pb-14" : isLanding ? "min-w-0 self-stretch pb-[clamp(1.5rem,4svh,3rem)] md:pt-[clamp(1.5rem,4svh,3rem)]" : footer ? "md:max-xl:pb-8" : "pb-[clamp(2rem,6svh,5rem)]",
        )}
      >
        {isLanding ? (
          // One quiet line in place of two pills: what it is, and which cohort.
          // Coral letters are too faint on the light theme's cream: there the dot alone carries the colour.
          <p className="m-0 flex items-center gap-2 text-sm font-bold text-coral [[data-theme=light]_&]:text-fg">
            <span aria-hidden="true" className="size-2 rounded-full bg-coral motion-safe:animate-pulse" />
            {training.cohort ? `${spotlightCopy.live} · ${training.cohort}` : spotlightCopy.live}
          </p>
        ) : (
          <div className="ma-cluster">
            <span className={cn("ma-tag gap-2", themed ? "bg-[var(--theme-primary)] text-[var(--theme-on-primary)]" : "ma-tag--coral")}>
              <span aria-hidden="true" className="size-2 animate-pulse bg-current motion-reduce:animate-none" />
              {spotlightCopy.live}
            </span>
            <span className="ma-tag ma-tag--soft">
              {training.cohort ? `${spotlightCopy.isNew} · ${training.cohort}` : spotlightCopy.isNew}
            </span>
          </div>
        )}

        <Heading
          id={titleId}
          style={isLanding ? { fontSize: landingTitleSize(training.title) } : undefined}
          className={cn(
            "m-0",
            isCard
              ? "mt-5 text-[clamp(1.75rem,3.4vw,2.75rem)] leading-[1.2] font-bold text-balance short:mt-3"
              : isLanding
                ? "mt-3 line-clamp-2 leading-[1.3] font-bold text-balance"
                : "t-hero mt-6",
          )}
        >
          {training.title}
        </Heading>
        {training.titleEn ? (
          <p dir="ltr" lang="en" className={cn(
              "m-0 font-[family-name:var(--font-raleway)] text-sm font-bold tracking-[0.2em] uppercase",
              // The hero type is set tight, so the dots of a final «ي» hang below its line box: clear them.
              isCard ? "mt-3" : isLanding ? "mt-3 max-w-full truncate" : "mt-7 short:mt-6",
              themed ? accentText : "text-coral [[data-theme=light]_&]:text-fg-muted",
            )}>
            {training.titleEn}
          </p>
        ) : null}
        {training.subtitle ? (
          <p
            className={cn(
              "m-0 max-w-[34rem]",
              isCard ? "mt-4 line-clamp-2 text-base leading-7 text-fg-muted short:mt-3" : isLanding ? "mt-4 line-clamp-2 text-base leading-7 text-fg-muted short:mt-3 md:text-lg md:leading-8" : "t-lead mt-6 short:mt-4",
            )}
          >
            {training.subtitle}
          </p>
        ) : null}

        <p className={cn("m-0 text-base", isCard || isLanding ? "mt-4 short:mt-3" : "mt-6 short:mt-4", isLanding && "max-w-full truncate")}>
          {spotlightCopy.ledBy} <strong className="font-bold">{training.trainerName}</strong>
          {training.trainerTitle ? <span className="text-fg-muted"> · {training.trainerTitle}</span> : null}
        </p>

        <ul
          className={cn(
            "m-0 grid w-full list-none gap-x-6 p-0 text-sm sm:grid-cols-2",
            isLanding ? "mt-5 gap-y-2 short:mt-4" : "gap-y-3 border-t border-line",
            isCard ? "mt-6 pt-5 short:mt-4 short:pt-3" : !isLanding && "mt-8 pt-6 short:mt-5 short:pt-4",
          )}
        >
          {facts.map(({ icon: Icon, label }) => (
            <li key={label} className="flex min-w-0 items-start gap-2">
              <Icon aria-hidden="true" className={cn("mt-0.5 size-4 shrink-0", accentText)} />
              <span className={cn(isLanding && "truncate")}>{label}</span>
            </li>
          ))}
        </ul>

        {training.price.current ? (
          <p className={cn("m-0 flex flex-wrap items-baseline gap-x-3 tabular-nums", isCard ? "mt-6 short:mt-4" : isLanding ? "mt-auto pt-6 short:pt-4" : "mt-8 short:mt-5")}>
            <AutoPrice price={training.price} className="text-3xl font-bold" struckClassName="text-lg text-fg-muted">
              {training.priceSar ? (
                <span className="text-sm text-fg-muted">
                  أو {formatNumber(training.priceSar)} {spotlightCopy.sar}
                </span>
              ) : null}
            </AutoPrice>
          </p>
        ) : null}

        {/* On a landing slide the price and the actions sit at the foot, wherever the texts above end. */}
        <div className={cn("ma-cluster", isLanding ? (training.price.current ? "mt-5 short:mt-4" : "mt-auto pt-6 short:pt-4") : "mt-6 short:mt-4")}>
          {isLanding || isCard ? (
            <ButtonLink href={training.href} variant="primary" size="lg">
              {spotlightCopy.details}
            </ButtonLink>
          ) : null}
          {training.trailerEmbedUrl ? (
            <TrailerButton
              embedUrl={training.trailerEmbedUrl}
              title={training.title}
              label={spotlightCopy.trailer}
              dialogLabel={spotlightCopy.trailerDialog}
            />
          ) : null}
          {actions}
        </div>
      </div>

      {isCard ? (
        <CardVisual training={training} theme={theme} />
      ) : training.heroImage ? (
        <div
          aria-hidden="true"
          // On the landing banner, phones get a short photo so the title and price stay on the first
          // screen (BUG-001); the training page keeps the taller hero. Beside the copy, the stage is as
          // tall as the copy: at a fixed height it sat at the band's foot, with the trainer below the fold.
          className={cn(
            "relative order-first overflow-hidden [container-type:inline-size] sm:h-[min(30rem,50svh)] md:order-none md:h-auto md:self-stretch",
            isLanding ? "mt-[clamp(1.5rem,4svh,3rem)] h-[min(13rem,26svh)]" : [
                  "h-[min(24rem,42svh)]",
                  // Wider than its column (into the gap and the page's side margin), so the cutout grows to the
                  // height of the copy instead of leaving an empty area above the trainers' heads.
                  "md:-ms-6 md:-me-16 min-[1360px]:-me-[min(11rem,calc((100vw-var(--container))/2))]",
                  footer && "md:max-xl:[mask-image:linear-gradient(to_bottom,black_86%,transparent)] xl:row-span-2",
                ],
          )}
        >
          {/* Watermark: the programme name, set huge in the poster face behind the trainer. Sized
              in container units so it stays inside this column instead of running under the copy. */}
          {training.titleEn ? (
            <span
              data-hero-watermark
              dir="ltr"
              style={{ fontSize: watermarkSize(training.titleEn) }}
              className={cn(
                "t-poster absolute inset-x-[4%] top-[2%] text-center leading-[0.9] [text-wrap:balance] break-words text-line select-none [mask-image:linear-gradient(to_bottom,black_55%,transparent)]",
                // The training page has the vertical word from `md` up.
                !isLanding && "md:hidden",
              )}
            >
              {training.titleEn}
            </span>
          ) : null}
          {/* Depth: an outlined frame offset behind the solid colour field, both flat. */}
          {/* Capped by the stage's width, like the cutout, so the head always clears the field's top edge. */}
          <div className="absolute inset-x-[16%] bottom-0 h-[min(72%,105cqw)] translate-x-4 -translate-y-4 rounded-t-panel border border-line-strong" />
          <div
            className={cn("absolute inset-x-[16%] bottom-0 h-[min(72%,105cqw)] rounded-t-panel", !themed && brandBg[training.color])}
            style={themed ? { background: "var(--theme-field)" } : undefined}
          />
          {/* The cutout is portrait (≈0.6:1) and `object-contain`: beside the copy it fills the column's
              width; above it (phones, tablets) its width follows the stage's height (24/30rem). */}
          <Image
            data-hero-cutout
            src={training.heroImage}
            alt=""
            fill
            sizes={isLanding ? "(min-width: 1200px) 550px, (min-width: 900px) 45vw, (min-width: 600px) 290px, 230px" : "(min-width: 1200px) 760px, (min-width: 768px) 52vw, (min-width: 600px) 290px, 230px"}
            loading={isLanding ? "lazy" : "eager"}
            fetchPriority={isLanding ? "low" : "high"}
            className="object-contain object-bottom"
          />
        </div>
      ) : training.coverImage ? (
        <div
          aria-hidden="true"
          className={cn("relative order-first flex items-center md:order-none md:self-center md:pb-10", isLanding ? "mt-[clamp(1.5rem,4svh,3rem)] h-[min(13rem,26svh)] md:h-auto" : footer && "xl:row-span-2")}
        >
          <CoverArt src={training.coverImage} eager={!isLanding} />
        </div>
      ) : null}

      {/* Under the copy on wide screens. On tablets it takes the full width below both columns: in the
          narrow copy column it made the hero far taller than the trainers can fill. */}
      {footer ? (
        <div className="-mt-10 min-w-0 pb-[clamp(2rem,6svh,5rem)] md:mt-0 md:max-xl:col-span-2 md:max-xl:-mt-8 xl:col-start-1">{footer}</div>
      ) : null}
    </div>
  );
}

/**
 * Cover art at its own proportions, so a wide LMS banner and a tall brochure are both shown whole, with no
 * colour field around them. `width`/`height` only reserve space: the file's real ratio wins once it loads.
 */
function CoverArt({ src, eager = false }: { src: string; eager?: boolean }) {
  return (
    <Image
      src={src}
      alt=""
      width={960}
      height={572}
      sizes="(min-width: 900px) 560px, 92vw"
      loading={eager ? "eager" : "lazy"}
      className="m-auto h-auto max-h-full w-auto max-w-full rounded-panel border border-line object-contain"
    />
  );
}

/**
 * The landing slide's title size: three steps by length, so a long programme name takes the same two
 * lines as a short one. Follows the viewport's width and height like the page's display type.
 */
function landingTitleSize(title: string): string {
  const scale = title.length <= 16 ? 1 : title.length <= 30 ? 0.82 : 0.68;
  return `calc(clamp(2rem, min(1rem + 3.6vw, 0.5rem + 5.5svh), 4rem) * ${scale})`;
}

/**
 * Poster-face size for the stage watermark: the longest word must fit the stage's width (the
 * condensed face runs ≈0.66em a capital), so long programme names wrap onto lines instead of
 * running past the edge. Capped at 7rem for short names.
 */
function watermarkSize(text: string): string {
  const longest = Math.max(4, ...text.split(/\s+/).map((word) => word.length));
  return `min(7rem, calc(92cqw / ${(longest * 0.66).toFixed(2)}))`;
}

/**
 * The card variant's stage: the trainer cutout on its brand field when there is one, otherwise the
 * cover art on its own, at its own proportions. Its height is capped by the viewport so a whole card fits under the sticky header while it is stacked.
 */
function CardVisual({ training, theme }: { training: LiveTrainingVM; theme: LiveTheme | null }) {
  if (!training.heroImage) {
    return training.coverImage ? (
      <div
        aria-hidden="true"
        data-live-visual
        // `mt-7` on phones keeps the art clear of the card's position counter.
        className="order-first mt-7 flex max-h-[min(26rem,48svh)] sm:max-h-[min(32rem,52svh)] md:order-none md:mt-0 md:max-h-[min(46rem,calc(100svh-var(--header-h)-8rem))] md:self-center md:pb-10"
      >
        <CoverArt src={training.coverImage} />
      </div>
    ) : null;
  }
  return (
    <div
      aria-hidden="true"
      data-live-visual
      className="relative order-first h-[min(26rem,48svh)] overflow-hidden [container-type:inline-size] sm:h-[min(32rem,52svh)] md:order-none md:h-[min(46rem,calc(100svh-var(--header-h)-8rem))]"
    >
      {training.titleEn ? (
        <span
          data-live-watermark
          dir="ltr"
          style={{ fontSize: watermarkSize(training.titleEn) }}
          className="t-poster absolute inset-x-[4%] top-[4%] md:hidden text-center leading-[0.9] [text-wrap:balance] break-words text-line select-none [mask-image:linear-gradient(to_bottom,black_55%,transparent)]"
        >
          {training.titleEn}
        </span>
      ) : null}
      <div className="absolute inset-x-[12%] bottom-0 h-[74%] translate-x-4 -translate-y-4 rounded-t-panel border border-line-strong" />
      <div
        className={cn("absolute inset-x-[12%] bottom-0 h-[74%] overflow-hidden rounded-t-panel", !theme && brandBg[training.color])}
        style={theme ? { background: "var(--theme-field)" } : undefined}
      />
      <Image
        data-live-cutout
        src={training.heroImage}
        alt=""
        fill
        sizes="(min-width: 900px) 340px, (min-width: 600px) 270px, 200px"
        className="object-contain object-bottom"
      />
    </div>
  );
}

/**
 * Cinematic spotlight for a live training (MasterClass-style banner), kept flat per the kit: a
 * black band, the trainer's cutout standing on one solid brand-colour field, poster-scale type.
 * Forced dark (`data-theme`) in both site themes. Server-rendered; only the trailer button ships JS.
 */
export function LiveSpotlight({ training, variant = "landing", actions, footer, theme = null }: SpotlightProps) {
  if (!training) {
    return null;
  }
  const isLanding = variant === "landing";

  return (
    <section
      id={isLanding ? "live" : undefined}
      data-live-hero={isLanding ? undefined : ""}
      aria-labelledby="live-spotlight-title"
      data-theme="dark"
      className={cn(
        "relative isolate overflow-hidden text-fg",
        isLanding && "bg-surface-alt",
        // Below the hero on the landing page: skip its style/layout/paint until it nears the viewport.
        isLanding && "cv-auto [contain-intrinsic-size:auto_1250px] md:[contain-intrinsic-size:auto_760px]",
      )}
    >
      {isLanding ? null : (
        // Detail hero backdrop: a pool of the trainer's colour (or coral) rising behind the stage,
        // and a dot grid fading toward the edges, over the page's own stage light.
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_28%_100%,var(--theme-glow,rgb(255_101_85/0.3)),transparent_62%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle,color-mix(in_srgb,var(--theme-accent,var(--text))_28%,transparent)_1px,transparent_1.6px)] bg-[length:20px_20px] [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_78%)]" />
        </div>
      )}
      {isLanding ? null : <OutlineWord text={training.titleEn} />}
      <SpotlightInner training={training} variant={variant} actions={actions} footer={footer} theme={theme} />
    </section>
  );
}
