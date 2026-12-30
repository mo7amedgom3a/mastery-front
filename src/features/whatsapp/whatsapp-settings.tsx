"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { PhoneInputField } from "@/components/ui/phone-input-field";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/features/student-study-agent/components/switch";
import { saveWhatsappPreferences, whatsappKeys, whatsappQueries, type WhatsappPreferences } from "@/lib/api/whatsapp";
import { cleanWhatsapp } from "@/lib/whatsapp";

/** The profile's «إشعارات واتساب»: the number, and what is sent to it. */
export function WhatsappSettings() {
  const saved = useQuery(whatsappQueries.preferences());
  if (saved.isPending) return <Skeleton className="h-40" />;
  if (saved.isError) return <p className="m-0 text-sm text-fg-muted">تعذّر تحميل إعدادات واتساب. حدّث الصفحة.</p>;
  return <SettingsForm key={saved.data.number ?? ""} saved={saved.data} />;
}

function SettingsForm({ saved }: { saved: WhatsappPreferences }) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState(saved.number ?? "");
  const [wrong, setWrong] = useState(false);
  const number = cleanWhatsapp(value);
  const save = useMutation({
    mutationFn: saveWhatsappPreferences,
    onSuccess: (next) => queryClient.setQueryData(whatsappKeys.preferences(), next),
  });
  const changed = value.trim() !== "" && number !== saved.number;

  return (
    <div className="flex flex-col gap-5">
      <form
        noValidate
        className="flex flex-col gap-3 md:max-w-md"
        onSubmit={(event) => {
          event.preventDefault();
          setWrong(!number);
          if (number) save.mutate({ number });
        }}
      >
        <PhoneInputField
          label="رقم واتساب"
          value={value}
          onChange={(next) => {
            setValue(next);
            setWrong(false);
            save.reset();
          }}
          error={wrong ? "تأكد من رمز الدولة والرقم." : undefined}
          disabled={save.isPending}
        />
        {changed ? (
          <Button type="submit" size="sm" className="self-start" disabled={save.isPending}>
            {save.isPending ? "جارٍ الحفظ…" : "احفظ الرقم"}
          </Button>
        ) : null}
      </form>
      <div className="flex flex-col gap-2 border-t border-line pt-3">
        <Switch
          label="طلباتي ومواعيدي"
          hint="الدفعات والأقساط، وتذاكر الدعم، ومواعيد الدبلومات المباشرة."
          checked={saved.service}
          onChange={(service) => save.mutate({ service })}
        />
        <Switch label="العروض" hint="خصومات ودورات جديدة. يمكنك إيقافها في أي وقت." checked={saved.offers} onChange={(offers) => save.mutate({ offers })} />
      </div>
      <p aria-live="polite" className="m-0 text-sm text-fg-muted">
        {save.isError ? "تعذّر الحفظ. تحقّق من اتصالك ثم حاول مجدداً." : save.isSuccess ? "تم الحفظ." : null}
      </p>
    </div>
  );
}
