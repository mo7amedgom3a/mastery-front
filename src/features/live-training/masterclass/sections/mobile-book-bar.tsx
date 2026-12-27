"use client";

import { useEffect, useRef, useState } from "react";

import { buttonClass } from "@/components/ui/button";
import { AutoPrice } from "@/features/promotions/components/auto-price";
import type { Pricing } from "@/lib/pricing";

/**
 * Phones and tablets: a bar fixed to the bottom with the price and «احجز مقعدك», linking to the booking
 * card. It shows once the hero's CTA has scrolled away and hides while the offer (with the real
 * booking card) is on screen, so there is always exactly one way to book in view.
 */
export function MobileBookBar({ price, label }: { price: Pricing; label: string }) {
  const [visible, setVisible] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const cta = document.querySelector("[data-mc-cta]")?.getBoundingClientRect();
      const offer = document.getElementById("offer")?.getBoundingClientRect();
      const viewport = window.innerHeight;
      const passed = !!cta && cta.bottom < 0;
      const offerOnScreen = !!offer && offer.top < viewport && offer.bottom > 0;
      setVisible(passed && !offerOnScreen);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  // While up, publish its height so the advisor launcher sits above it (same contract as the course bar).
  useEffect(() => {
    const bar = barRef.current;
    if (!visible || !bar) return;
    const root = document.documentElement;
    root.style.setProperty("--buy-bar-h", `${bar.offsetHeight}px`);
    return () => {
      root.style.removeProperty("--buy-bar-h");
    };
  }, [visible]);

  return (
    <div
      ref={barRef}
      aria-hidden={!visible}
      inert={!visible}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-[var(--line)] bg-[color-mix(in_srgb,var(--surface)_94%,transparent)] px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur transition-transform duration-300 motion-reduce:transition-none lg:hidden ${
        visible ? "translate-y-0" : "translate-y-full"
      }`}
    >
      <div className="mx-auto flex max-w-xl items-center gap-4">
        {price.current ? (
          <span className="flex flex-col tabular-nums">
            <AutoPrice price={price} className="mc-offer__price text-xl font-bold" />
          </span>
        ) : null}
        <a href="#booking" className={`${buttonClass({ variant: "primary", block: true })} flex-1`}>
          {label}
        </a>
      </div>
    </div>
  );
}
