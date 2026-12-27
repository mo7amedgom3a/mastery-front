"use client";

import { Gift } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

import { useStartCheckout } from "@/features/checkout/api/use-start-checkout";

import type { Giftable } from "./gift-dialog";

// Loaded on the first press, like the pay dialog.
const GiftDialog = dynamic(() => import("./gift-dialog"), { ssr: false });

/** Buys this product or plan for another person. Shown to customers who own it too: it isn't for them. */
export function GiftButton({ what }: { what: Giftable }) {
  const [open, setOpen] = useState(false);
  const checkout = useStartCheckout();
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          checkout.clearError();
          setOpen(true);
        }}
        className="ma-btn ma-btn--soft ma-btn--block gap-2"
      >
        <Gift aria-hidden="true" className="size-5 fill-none" />
        أهدِها لشخص تحبه
      </button>
      {open ? <GiftDialog what={what} checkout={checkout} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
