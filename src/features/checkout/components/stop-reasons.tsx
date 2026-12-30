"use client";

import { useMutation } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import { useState, type ReactNode } from "react";

import { AppLink } from "@/components/ui/app-link";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { useAdvisorStore } from "@/features/advisor/model/store";
import { answerCheckout, type CheckoutAnswerRequest } from "@/lib/api/commerce";
import { formatDate } from "@/lib/format";
import { captureEvent } from "@/lib/observability/posthog";

import { ChoiceChips } from "./pay-ways";

export type StopReason = CheckoutAnswerRequest["reason"];

const REASONS: { value: StopReason; label: string; name: string }[] = [
  { value: "price", label: "المبلغ كبير دفعة واحدة", name: "المبلغ كبير دفعة واحدة" },
  { value: "payment", label: "واجهت مشكلة في الدفع", name: "واجهت مشكلة في الدفع" },
  { value: "unsure", label: "لست متأكدًا أنه يناسبني", name: "لست متأكدًا أنه يناسبني" },
  { value: "later", label: "سأدفع لاحقًا", name: "سأدفع لاحقًا" },
];

type Days = NonNullable<CheckoutAnswerRequest["remind_in_days"]>;
const DAYS: { value: Days; label: string; name: string }[] = [
  { value: 1, label: "غدًا", name: "ذكّرني غدًا" },
  { value: 3, label: "بعد 3 أيام", name: "ذكّرني بعد 3 أيام" },
  { value: 7, label: "بعد أسبوع", name: "ذكّرني بعد أسبوع" },
];

/** «ما الذي أوقفك؟»: one press, answered in place with what helps. The answer is kept with the order for the sales team. */
export function StopReasons({
  orderId,
  reason,
  onReason,
  payAnotherWay,
  refundable,
  whatsapp,
}: {
  orderId: string;
  reason: StopReason | null;
  onReason: (reason: StopReason) => void;
  payAnotherWay: ReactNode;
  /** Under the 30-day refund policy (consultations are not). */
  refundable: boolean;
  whatsapp: ReactNode;
}) {
  // Kept in the background: a failed save must not get in the way of paying.
  const save = useMutation({ mutationFn: (answer: CheckoutAnswerRequest) => answerCheckout(orderId, answer) });

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <h2 className="m-0 text-lg font-bold">ما الذي أوقفك؟</h2>
      <ChoiceChips
        label="ما الذي أوقفك؟"
        options={REASONS}
        value={reason}
        onChange={(next) => {
          onReason(next);
          save.mutate({ reason: next });
          captureEvent("checkout_stop_reason", { order_id: orderId, reason: next });
        }}
      />
      <div aria-live="polite" className="flex min-w-0 flex-col items-start gap-4 empty:hidden">
        {reason === "price" || reason === "payment" ? (
          <>
            {payAnotherWay}
            {whatsapp}
          </>
        ) : reason === "unsure" ? (
          <>
            <p className="m-0 max-w-[56ch] leading-7">
              اسأل مرشد ماستري أو فريقنا قبل أن تدفع.
              {refundable ? (
                <>
                  {" "}
                  وإن دفعت ثم غيّرت رأيك، <AppLink href={routes.refundTerms} className="ma-link">تسترد المبلغ خلال 30 يومًا</AppLink> ما لم يبدأ التعلم.
                </>
              ) : null}
            </p>
            <div className="ma-cluster">
              <Button variant="soft" onClick={() => useAdvisorStore.getState().setOpen(true)}>
                اسأل المرشد
              </Button>
              {whatsapp}
            </div>
          </>
        ) : reason === "later" ? (
          <Reminder orderId={orderId} />
        ) : null}
      </div>
    </div>
  );
}

function Reminder({ orderId }: { orderId: string }) {
  const [days, setDays] = useState<Days | null>(null);
  const remind = useMutation({ mutationFn: (value: Days) => answerCheckout(orderId, { reason: "later", remind_in_days: value }) });
  return (
    <>
      <p className="m-0 leading-7">متى نذكّرك على بريدك؟ رسالة واحدة فقط.</p>
      <ChoiceChips
        label="متى نذكّرك؟"
        options={DAYS}
        value={days}
        disabled={remind.isPending}
        onChange={(value) => {
          setDays(value);
          remind.mutate(value);
        }}
      />
      {remind.data?.remind_at ? (
        <p role="status" className="m-0 flex items-center gap-2 font-bold">
          <CircleCheck aria-hidden="true" className="size-5 shrink-0 fill-none text-green" />
          سنذكّرك يوم {formatDate(remind.data.remind_at)}.
        </p>
      ) : remind.isError ? (
        <p role="alert" className="m-0 text-sm leading-6 font-medium">
          تعذّر حفظ التذكير. اختر الموعد مرة أخرى.
        </p>
      ) : null}
    </>
  );
}
