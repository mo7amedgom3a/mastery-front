"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { useState } from "react";

import { PhoneInputField } from "@/components/ui/phone-input-field";
import { saveWhatsappPreferences, whatsappKeys, whatsappQueries } from "@/lib/api/whatsapp";
import { useAuthStore } from "@/lib/auth/store";
import { cleanWhatsapp } from "@/lib/whatsapp";

/** Enough digits typed to say that the number is wrong, rather than unfinished. */
export const looksWrong = (value: string) => cleanWhatsapp(value) === null && value.replace(/^\+\d+ ?/, "").replace(/\D/g, "").length >= 7;

/**
 * The WhatsApp number asked for while paying. `required`: a live diploma, whose dates and joining details go there.
 * `optional`: payments that come back later (installments, a subscription), asked only when no number is known yet.
 */
export function useCheckoutWhatsapp(ask: "required" | "optional" | null) {
  const queryClient = useQueryClient();
  const signedIn = useAuthStore((state) => state.status === "authenticated");
  const saved = useQuery({ ...whatsappQueries.preferences(), enabled: ask !== null && signedIn });
  const [typed, setTyped] = useState<string | null>(null);
  const [offers, setOffers] = useState(false);
  const required = ask === "required";
  const shown = required || (ask === "optional" && signedIn && saved.data?.number === null);
  const value = typed ?? saved.data?.number ?? "";
  const number = shown ? cleanWhatsapp(value) : null;

  /** Kept for the next messages too. It never holds up the payment. */
  const save = () => {
    if (!signedIn || !number) return;
    const changes = { ...(number !== saved.data?.number ? { number } : {}), ...(offers && !saved.data?.offers ? { offers } : {}) };
    if (Object.keys(changes).length === 0) return;
    saveWhatsappPreferences(changes)
      .then((next) => queryClient.setQueryData(whatsappKeys.preferences(), next))
      .catch(() => undefined);
  };

  return { shown, required, value, setValue: setTyped, number, missing: required && number === null, offers, setOffers, askOffers: !saved.data?.offers, save };
}

/** `lead`: what will be sent there. */
export function CheckoutWhatsapp({ state, lead, disabled }: { state: ReturnType<typeof useCheckoutWhatsapp>; lead?: string; disabled?: boolean }) {
  if (!state.shown) return null;
  return (
    <div className="flex flex-col gap-3 rounded-panel border border-line bg-surface-alt p-4">
      <p className="m-0 flex items-start gap-2 text-sm leading-6">
        <MessageCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0 fill-none text-accent" />
        {lead ?? "نرسل لك على واتساب موعد البداية وتفاصيل الدخول. اكتب الرقم الذي تستخدمه عليه."}
      </p>
      <PhoneInputField
        label={state.required ? "رقم واتساب" : "رقم واتساب (اختياري)"}
        value={state.value}
        onChange={state.setValue}
        error={looksWrong(state.value) ? "تأكد من رمز الدولة والرقم." : undefined}
        disabled={disabled}
        required={state.required}
      />
      {state.askOffers ? (
        <label className="ma-check min-h-9 text-sm">
          <input type="checkbox" checked={state.offers} disabled={disabled} onChange={(event) => state.setOffers(event.target.checked)} />
          <span>أرسلوا لي العروض أيضًا على واتساب</span>
        </label>
      ) : null}
    </div>
  );
}
