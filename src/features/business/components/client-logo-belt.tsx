"use client";

import { clsx } from "clsx";
import Image from "next/image";
import { useEffect, useRef } from "react";

import { loadGsap } from "@/components/motion/gsap";

import { clientLogos, type ClientLogo } from "../content/client-logos";

/**
 * Client-logo belt in the Sales Academy style (b2b_sites/sales_academy `Proof` + `motion/Marquee`):
 * one-tone logos, faded edges, wide gaps. The loop is GSAP — `xPercent: -50`, paused off-screen,
 * slowed to 0.15× under the pointer, and pushed along for a moment by a fast scroll in either
 * direction. A CSS keyframe loop is the fallback until GSAP takes over (`.client-belt--gsap`);
 * under reduced motion the belt stands still and scrolls by hand.
 */
export function ClientLogoBelt({
  label = "شركات تثق بماستري لتدريب فرقها",
  logos = clientLogos,
  className,
}: {
  label?: string;
  logos?: readonly ClientLogo[];
  className?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let cancelled = false;
    let cleanup = () => {};

    void loadGsap()
      .then(({ gsap, ScrollTrigger }) => {
        if (cancelled) return;
        const root = track.parentElement;
        root?.classList.add("client-belt--gsap");

        // Shorter loop on phones so the belt doesn't feel stalled on a narrow screen.
        const duration = window.matchMedia("(max-width: 767px)").matches ? 34 : 50;
        const loop = gsap.to(track, { xPercent: -50, duration, ease: "none", repeat: -1 });
        // Start deep into the infinite repeat so a reverse push never hits time 0.
        loop.totalTime(duration * 500);

        let hovering = false;
        const slow = () => {
          hovering = true;
          gsap.to(loop, { timeScale: 0.15, duration: 0.6 });
        };
        const normal = () => {
          hovering = false;
          gsap.to(loop, { timeScale: 1, duration: 0.6 });
        };
        track.addEventListener("pointerenter", slow);
        track.addEventListener("pointerleave", normal);

        // Scrolling gives the belt a short push in the scroll direction, then it eases back.
        const push = ScrollTrigger.create({
          trigger: track,
          start: "top bottom",
          end: "bottom top",
          onUpdate: (self) => {
            if (hovering) return;
            const boost = Math.min(Math.abs(self.getVelocity()) / 350, 4);
            const sign = self.direction < 0 ? -1 : 1;
            gsap
              .timeline({ overwrite: true })
              .to(loop, { timeScale: sign * (1 + boost), duration: 0.2, ease: "power1.out" })
              .to(loop, { timeScale: 1, duration: 1.1, ease: "power2.out" });
          },
        });

        const observer = new IntersectionObserver(([entry]) => {
          if (entry?.isIntersecting) loop.play();
          else loop.pause();
        });
        observer.observe(track);

        cleanup = () => {
          observer.disconnect();
          push.kill();
          track.removeEventListener("pointerenter", slow);
          track.removeEventListener("pointerleave", normal);
          loop.kill();
          root?.classList.remove("client-belt--gsap");
        };
      })
      .catch(() => {
        // The CSS keyframes keep the belt moving.
      });

    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);

  if (logos.length === 0) return null;

  const group = (hidden: boolean) => (
    <ul className="client-belt__group" aria-hidden={hidden || undefined} inert={hidden}>
      {logos.map((logo) => (
        <li key={logo.src} className="client-belt__logo" title={logo.name}>
          <Image src={logo.src} alt={hidden ? "" : logo.name} width={logo.width} height={logo.height} loading="lazy" unoptimized />
        </li>
      ))}
    </ul>
  );

  return (
    <div className={clsx("client-belt", className)} role="region" aria-label={label}>
      <div ref={trackRef} className="client-belt__track">
        {group(false)}
        {group(true)}
      </div>
    </div>
  );
}
