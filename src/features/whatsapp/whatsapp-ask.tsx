"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, MessageCircle } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { PhoneInputField } from "@/components/ui/phone-input-field";
import { saveWhatsappPreferences, whatsappKeys, whatsappQueries } from "@/lib/api/whatsapp";
import { useAuthStore } from "@/lib/auth/store";
import { cleanWhatsapp } from "@/lib/whatsapp";

/** «ونخبرك على واتساب أيضًا»: a number for someone who has none saved. Says where it goes once there is one. */
export function WhatsappAsk({ lead }: { lead: string }) {
  const queryClient = useQueryClient();
  const signedIn = useAuthStore((state) => state.status === "authenticated");
  const saved = useQuery({ ...whatsappQueries.preferences(), enabled: signedIn });
  const [value, setValue] = useState("");
  const [tried, setTried] = useState(false);
  const number = cleanWhatsapp(value);
  const save = useMutation({
    mutationFn: (next: string) => saveWhatsappPreferences({ number: next }),
    onSuccess: (next) => queryClient.setQueryData(whatsappKeys.preferences(), next),
  });

  const submit = () => {
    setTried(true);
    if (number) save.mutate(number);
  };

  if (!signedIn || !saved.data || !saved.data.service) return null;
  if (saved.data.number) {
    return (
      <p role="status" className="m-0 flex items-center gap-2 text-sm">
        <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-success" />
        <span>
          وعلى واتساب:{" "}
          <bdi dir="ltr" className="font-bold tabular-nums">
            {saved.data.number}
          </bdi>
        </span>
      </p>
    );
  }
  return (
    // Not a form: it also sits inside the support ticket's, which Enter here must not send.
    <div
      className="flex flex-col gap-3 border-t border-line pt-3"
      onKeyDown={(event) => {
        if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return;
        event.preventDefault();
        submit();
      }}
    >
      <p className="m-0 flex items-start gap-2 text-sm leading-6">
        <MessageCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0 fill-none text-accent" />
        {lead}
      </p>
      <PhoneInputField
        label="رقم واتساب (اختياري)"
        value={value}
        onChange={(next) => {
          setValue(next);
          setTried(false);
        }}
        error={tried && !number ? "تأكد من رمز الدولة والرقم." : undefined}
        disabled={save.isPending}
      />
      {save.isError ? (
        <p role="alert" className="m-0 text-sm text-danger">
          تعذّر حفظ الرقم. حاول مجدداً.
        </p>
      ) : null}
      <Button type="button" variant="soft" size="sm" className="self-start" disabled={save.isPending || !value.trim()} onClick={submit}>
        {save.isPending ? "جارٍ الحفظ…" : "احفظ الرقم"}
      </Button>
    </div>
  );
}
