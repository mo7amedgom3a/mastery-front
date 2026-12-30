"use client";

import { Loader2, Play } from "lucide-react";
import Image from "next/image";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { buttonClass } from "@/components/ui/button";
import { youtubeEmbedUrl } from "@/lib/youtube";

import { OutlineWord } from "../../components/outline-word";
import { sectionWord } from "../../content/section-words";
import type { MasterclassContent, PhaseTone } from "../content/types";
import { loadGsap, requestRefresh } from "../motion/gsap";

type Speaker = { name: string; role: string; tone: PhaseTone; photo: string };

type FilmProps = {
  videoId: string;
  title: string;
  film: MasterclassContent["film"];
  speakers: Speaker[];
  ctaLabel: string;
};

/** The film window: poster + play pill; the YouTube player mounts (and starts, with sound) only on a click. */
function FilmFrame({ videoId, title }: { videoId: string; title: string }) {
  const [started, setStarted] = useState(false);
  const [ready, setReady] = useState(false);
  const loading = started && !ready;

  return (
    <div className="mc-film__glow">
      <div className="mc-film__frame">
        <Image
          src={`https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`}
          alt=""
          fill
          sizes="(min-width: 1100px) 1040px, 100vw"
          className="object-cover"
        />
        {started ? (
          <iframe
            src={youtubeEmbedUrl(videoId)}
            title={title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            onLoad={() => setReady(true)}
            className={`mc-film__embed ${ready ? "is-loaded" : ""}`}
          />
        ) : null}
        {!ready ? (
          <button
            type="button"
            className="mc-film__play"
            onClick={() => setStarted(true)}
            disabled={loading}
            aria-busy={loading}
            aria-label={loading ? "جارٍ تحميل الفيديو" : `شاهد الفيديو: ${title}`}
          >
            <span className="mc-film__pill">
              <span className="mc-film__pill-icon" aria-hidden="true">
                {loading ? <Loader2 className="size-[18px] animate-spin" /> : <Play className="size-[18px] fill-current" />}
              </span>
              {loading ? "جارٍ التحميل…" : "شاهد الفيديو"}
            </span>
          </button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The intro film under the hero, in the Sales Academy hero's motion: while the hero leaves
 * (`MasterclassMotion`), the film window rises out of the page and expands inside its spinning brand
 * border, then the film's headline and the two speakers join it. The stage pins for a scroll's worth
 * (scrubbed, so scrolling back reverses it). Reduced motion and no JS: the film simply sits in the flow.
 */
export function MasterclassFilm({ videoId, title, film, speakers, ctaLabel }: FilmProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const track = trackRef.current;
    if (!track || reduce) return;
    let cancelled = false;
    let cleanup = () => {};

    void loadGsap()
      .then(({ gsap }) => {
        if (cancelled) return;
        const frame = track.querySelector<HTMLElement>("[data-film-window]");
        const swap = track.querySelector<HTMLElement>("[data-film-swap]");
        const people = track.querySelector<HTMLElement>("[data-film-speakers]");
        const glow = track.querySelector<HTMLElement>("[data-film-halo]");
        if (!frame || !swap || !people) return;

        const mm = gsap.matchMedia();
        mm.add({ phone: "(max-width: 767px)", wide: "(min-width: 768px)", motion: "(prefers-reduced-motion: no-preference)" }, (context) => {
          const { phone, motion } = context.conditions as { phone: boolean; wide: boolean; motion: boolean };
          if (!motion) return;
          track.dataset.cinema = "true";
          gsap.set(frame, { scale: phone ? 0.7 : 0.72, y: phone ? 40 : 72, transformOrigin: "50% 50%" });
          gsap.set([swap, people], { autoAlpha: 0, y: 20 });
          const timeline = gsap.timeline({
            defaults: { ease: "none" },
            scrollTrigger: { trigger: track, start: "top 85%", end: "bottom bottom", scrub: phone ? 0.5 : 0.8, invalidateOnRefresh: true },
          });
          timeline
            .to(frame, { scale: 1, y: 0, duration: 1, ease: "power2.inOut" }, 0)
            .to(swap, { autoAlpha: 1, y: 0, duration: 0.3, ease: "power2.out" }, 0.5)
            .to(people, { autoAlpha: 1, y: 0, duration: 0.3, ease: "power2.out" }, 0.62);
          if (glow) timeline.fromTo(glow, { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.8 }, 0);
          // Hold the settled film for a beat before the page moves on.
          timeline.to({}, { duration: 0.25 });
          requestRefresh();
          return () => {
            delete track.dataset.cinema;
          };
        });
        cleanup = () => mm.revert();
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [reduce]);

  return (
    <section id="film" aria-labelledby="film-title" className="mc-film">
      <OutlineWord text={sectionWord("film")} />
      <div ref={trackRef} className="mc-film__track">
        <div className="mc-film__stage">
          <span data-film-halo aria-hidden="true" className="mc-film__halo" />
          <div data-film-swap className="ma-container flex flex-col items-center text-center">
            <p className="mc-eyebrow m-0">{film.kicker}</p>
            <h2 id="film-title" className="t-section m-0 mt-2">
              {film.title}
            </h2>
          </div>
          <div data-film-window className="mc-film__window">
            <FilmFrame videoId={videoId} title={title} />
          </div>
          <div data-film-speakers className="ma-container flex flex-col items-center gap-4">
            <ul className="m-0 flex list-none flex-wrap justify-center gap-3 p-0">
              {speakers.map((speaker) => (
                <li key={speaker.name} className={`mc-tone-${speaker.tone} mc-film__speaker`}>
                  <Image src={speaker.photo} alt="" width={40} height={40} className="mc-avatar size-10" />
                  <span className="flex min-w-0 flex-col">
                    <strong className="text-sm font-bold">{speaker.name}</strong>
                    <span className="line-clamp-1 text-xs text-fg-muted">{speaker.role}</span>
                  </span>
                </li>
              ))}
            </ul>
            <a href="#booking" className={buttonClass({ variant: "primary", size: "md" })}>
              {ctaLabel}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
