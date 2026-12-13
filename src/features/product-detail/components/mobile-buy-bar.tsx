"use client";

import { useEffect, useRef, useState } from "react";

import { isFreeEnrollable, isPurchasable, toShopItem, type ShopSource } from "@/components/shop/card-actions-for";
import { BuyNowButton } from "@/features/checkout/components/buy-now-button";
import { EnrollFreeButton } from "@/features/checkout/components/enroll-free-button";
import { useIsOwned } from "@/lib/shop/use-owned-products";

import type { ProductKind } from "../model/types";

/** Ids of the inline purchase cards on phones (under the video and at the end of the details). */
export const PURCHASE_TOP_ID = "purchase-top";
export const PURCHASE_END_ID = "purchase-end";

/**
 * Phones only: a bar fixed to the bottom of the screen with the price and the buy (or free enrol)
 * button. It shows once the purchase card under the video has scrolled away, and hides while
 * the end card is on screen, so there is always one way to pay in view. Hidden for owners.
 */
export function MobileBuyBar({ kind, source }: { kind: ProductKind; source: ShopSource }) {
  const item = toShopItem(kind, source);
  const owned = useIsOwned(item);
  const [visible, setVisible] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Look the cards up on every check: streaming can swap the nodes after mount, so an observer
    // holding the first ones would watch detached elements and never fire.
    let frame = 0;
    const update = () => {
      frame = 0;
      const top = document.getElementById(PURCHASE_TOP_ID)?.getBoundingClientRect();
      const end = document.getElementById(PURCHASE_END_ID)?.getBoundingClientRect();
      const viewport = window.innerHeight;
      const topPassed = !!top && top.height > 0 && top.bottom < 0;
      const endOnScreen = !!end && end.height > 0 && end.top < viewport && end.bottom > 0;
      setVisible(topPassed && !endOnScreen);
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

  const purchasable = isPurchasable(kind, source);
  const free = isFreeEnrollable(kind, source);
  const shown = visible && !owned && (purchasable || free);

  // While the bar is up, publish its height so other fixed corner buttons (the advisor launcher)
  // can sit above it instead of covering the buy button.
  useEffect(() => {
    const bar = barRef.current;
    if (!shown || !bar) return;
    const root = document.documentElement;
    root.style.setProperty("--buy-bar-h", `${bar.offsetHeight}px`);
    return () => {
      root.style.removeProperty("--buy-bar-h");
    };
  }, [shown]);

  if (owned || (!purchasable && !free)) return null;

  return (
    <div
      ref={barRef}
      aria-hidden={!visible}
      inert={!visible}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-line-strong bg-surface/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-16px_rgba(0,0,0,.4)] backdrop-blur transition-transform duration-300 motion-reduce:transition-none lg:hidden ${
        visible ? "translate-y-0" : "translate-y-full"
      }`}
    >
      <div className="mx-auto flex max-w-xl items-center gap-4">
        <div className="flex min-w-0 flex-col tabular-nums">
          {source.price.free ? (
            <span className="font-bold">مجاني</span>
          ) : (
            <>
              <span dir="ltr" className="text-xl font-bold">
                {source.price.current}
              </span>
              {source.price.original ? (
                <del dir="ltr" className="text-sm text-fg-muted">
                  {source.price.original}
                </del>
              ) : null}
            </>
          )}
        </div>
        <div className="min-w-0 flex-1">{purchasable ? <BuyNowButton item={item} /> : <EnrollFreeButton item={item} />}</div>
      </div>
    </div>
  );
}
