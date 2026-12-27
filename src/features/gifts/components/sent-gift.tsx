"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { describedBy, Field } from "@/components/ui/form-field";
import { ApiError } from "@/lib/api/client";
import { changeGiftRecipient, giftKeys, resendGift, type MyGift } from "@/lib/api/gifts";
import { useAuthStore } from "@/lib/auth/store";
import { formatDate } from "@/lib/format";

import { emailProblem, periodText } from "../model/gift-form";

const STATUS: Record<MyGift["status"], { label: string; tone: string }> = {
  awaiting_payment: { label: "بانتظار الدفع", tone: "ma-tag--soft" },
  sent: { label: "بانتظار أن يفتحها", tone: "ma-tag--soft" },
  on_hold: { label: "موقوفة مؤقتاً", tone: "ma-tag--pink" },
  accepted: { label: "فُتحت", tone: "ma-tag--green" },
  refunded: { label: "مستردّة", tone: "ma-tag--pink" },
  cancelled: { label: "ملغاة", tone: "ma-tag--pink" },
};

function problem(error: unknown): string {
  const detail = error instanceof ApiError ? error.details.detail : null;
  if (typeof detail === "string") {
    if (detail.includes("two minutes")) return "أرسلناها قبل لحظات. انتظر دقيقتين قبل إرسالها مجدداً.";
    if (detail.includes("too many times")) return "أُرسلت هذه الهدية مرات كثيرة. تواصل مع الدعم لنساعدك.";
    if (detail.includes("not yours")) return "هذا بريدك أنت. اكتب بريد الشخص الذي تهديه.";
    if (detail.includes("not opened yet")) return "تغيّرت حالة الهدية. حدّث الصفحة.";
  }
  return "تعذّر الإرسال الآن. حاول مرة أخرى بعد قليل.";
}

export function SentGift({ gift, headingLevel: Heading = "h2" }: { gift: MyGift; headingLevel?: "h2" | "h3" }) {
  const client = useQueryClient();
  const [editing, setEditing] = useState(false);
  const refresh = () => client.invalidateQueries({ queryKey: giftKeys.all });
  const resend = useMutation({ mutationFn: () => resendGift(gift.gift_id), onSuccess: refresh });
  const status = STATUS[gift.status];
  const period = periodText(gift.billing_interval);
  return (
    <article className="flex flex-col gap-4 rounded-panel border border-line p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Heading className="m-0 min-w-0 text-lg leading-7 font-bold">
          {gift.product_title}
          {period ? ` · ${period}` : null}
        </Heading>
        <span className={`ma-tag ${status.tone}`}>{status.label}</span>
      </div>
      <dl className="m-0 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
        <div className="min-w-0">
          <dt className="text-fg-muted">إلى</dt>
          <dd className="m-0 font-bold wrap-anywhere">{gift.recipient_name}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-fg-muted">بريده</dt>
          <dd className="m-0 font-bold break-all">
            <bdi dir="ltr">{gift.recipient_email}</bdi>
          </dd>
        </div>
        <div>
          <dt className="text-fg-muted">{gift.accepted_at ? "فتحها في" : "أهديتها في"}</dt>
          <dd className="m-0 font-bold">{formatDate(gift.accepted_at ?? gift.paid_at ?? gift.created_at)}</dd>
        </div>
      </dl>
      {gift.message ? <p className="m-0 text-sm leading-7 whitespace-pre-line wrap-anywhere text-fg-muted">«{gift.message}»</p> : null}
      {gift.status === "sent" ? (
        editing ? (
          <EditEmail
            gift={gift}
            onClose={() => setEditing(false)}
            onSaved={async () => {
              await refresh();
              setEditing(false);
            }}
          />
        ) : (
          <div className="flex flex-wrap gap-2">
            {gift.can_resend ? (
              <Button size="sm" variant="soft" disabled={resend.isPending} aria-busy={resend.isPending} onClick={() => resend.mutate()}>
                {resend.isPending ? "جارٍ الإرسال…" : "أعد إرسال الرسالة"}
              </Button>
            ) : null}
            <Button size="sm" variant="soft" onClick={() => setEditing(true)}>
              صحّح البريد
            </Button>
          </div>
        )
      ) : null}
      <p role="status" className="m-0 text-sm text-fg-muted empty:hidden">
        {resend.isSuccess ? "أرسلنا الهدية مجدداً." : resend.error ? problem(resend.error) : null}
      </p>
    </article>
  );
}

function EditEmail({ gift, onClose, onSaved }: { gift: MyGift; onClose: () => void; onSaved: () => Promise<void> }) {
  const id = useId();
  const ownEmail = useAuthStore((state) => state.user?.email ?? null);
  const [email, setEmail] = useState(gift.recipient_email);
  const [invalid, setInvalid] = useState<string>();
  const save = useMutation({
    mutationFn: () => changeGiftRecipient(gift.gift_id, { recipient_email: email.trim() }),
    onSuccess: onSaved,
  });
  const error = invalid ?? (save.error ? problem(save.error) : undefined);
  const hint = "نرسل الهدية إلى البريد الجديد، ويتوقف الرابط الذي أُرسل إلى البريد القديم.";
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = emailProblem(email, ownEmail);
    setInvalid(found);
    if (!found) save.mutate();
  };
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3">
      <Field id={id} label="البريد الصحيح" required error={error} hint={hint}>
        <input
          id={id}
          type="email"
          dir="ltr"
          className="ma-input"
          autoComplete="off"
          maxLength={320}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setInvalid(undefined);
            save.reset();
          }}
          {...describedBy(id, error, hint)}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" variant="primary" disabled={save.isPending || email.trim() === gift.recipient_email}>
          {save.isPending ? "جارٍ الحفظ…" : "احفظ وأرسل"}
        </Button>
        <Button type="button" size="sm" variant="soft" disabled={save.isPending} onClick={onClose}>
          إلغاء
        </Button>
      </div>
    </form>
  );
}
