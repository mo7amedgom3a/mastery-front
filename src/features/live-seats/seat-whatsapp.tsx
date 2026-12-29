"use client";

import { useQuery } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { useState } from "react";

import { PhoneInputField } from "@/components/ui/phone-input-field";
import { customerQueries } from "@/lib/api/customers";
import { useAuthStore } from "@/lib/auth/store";
import { cleanWhatsapp } from "@/lib/whatsapp";

/** The WhatsApp number asked for at checkout, starting from the account's phone when that says its country. */
export function useSeatWhatsapp(asked: boolean) {
  const signedIn = useAuthStore((state) => state.status === "authenticated");
  const me = useQuery({ ...customerQueries.me(), enabled: asked && signedIn });
  const [typed, setTyped] = useState<string | null>(null);
  const value = typed ?? (me.data?.phone?.startsWith("+") ? me.data.phone : "");
  const number = asked ? cleanWhatsapp(value) : null;
  return { asked, value, setValue: setTyped, number, missing: asked && number === null };
}

/**
 * A live diploma's seat sold before its date or its course is ready: the number the team sends the start date and the
 * joining details to. Required to pay.
 */
export function SeatWhatsapp({ state, disabled }: { state: ReturnType<typeof useSeatWhatsapp>; disabled?: boolean }) {
  if (!state.asked) return null;
  // Not while it is still being typed: from seven digits on, a number that can't be right says so.
  const wrong = state.missing && state.value.replace(/^\+\d+ ?/, "").replace(/\D/g, "").length >= 7;
  return (
    <div className="flex flex-col gap-3 rounded-panel border border-line bg-surface-alt p-4">
      <p className="m-0 flex items-start gap-2 text-sm leading-6">
        <MessageCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0 fill-none text-accent" />
        نرسل لك على واتساب موعد البداية وتفاصيل الدخول. اكتب الرقم الذي تستخدمه عليه.
      </p>
      <PhoneInputField
        label="رقم واتساب"
        value={state.value}
        onChange={state.setValue}
        error={wrong ? "تأكد من رمز الدولة والرقم." : undefined}
        disabled={disabled}
        required
      />
    </div>
  );
}
