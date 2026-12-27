"use client";

import { QueryClientContext } from "@tanstack/react-query";
import { ArrowLeft, Gift, Lock, X } from "lucide-react";
import { useContext, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";

import { QueryProvider } from "@/components/providers/query-provider";
import { CharCounter, describedBy, Field, FormError } from "@/components/ui/form-field";
import type { GiftDetails, useStartCheckout } from "@/features/checkout/api/use-start-checkout";
import { CheckoutRedirectOverlay } from "@/features/checkout/components/checkout-redirect-overlay";
import PayDialog from "@/features/checkout/components/pay-dialog";
import { PlanCoupon, usePlanCoupon } from "@/features/subscriptions/components/plan-coupon";
import type { PlanVM } from "@/features/subscriptions/model/plans";
import { useAuthStore } from "@/lib/auth/store";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import type { ShopItem } from "@/lib/shop/store";

import { GiftSummary } from "./gift-summary";
import { EMPTY_GIFT, giftErrors, MAX_MESSAGE, MAX_NAME, periodText, type GiftErrors } from "../model/gift-form";

export type Giftable = { kind: "item"; item: ShopItem } | { kind: "plan"; plan: PlanVM };

type GiftDialogProps = { what: Giftable; checkout: ReturnType<typeof useStartCheckout>; onClose: () => void };

/** A gift in two steps: who it is for, then paying. Product pages don't mount React Query, so it brings its own. */
export default function GiftDialogWithQueries(props: GiftDialogProps) {
  const client = useContext(QueryClientContext);
  return client ? (
    <GiftDialog {...props} />
  ) : (
    <QueryProvider>
      <GiftDialog {...props} />
    </QueryProvider>
  );
}

function GiftDialog({ what, checkout, onClose }: GiftDialogProps) {
  const user = useAuthStore((state) => state.user);
  const [gift, setGift] = useState<GiftDetails>(EMPTY_GIFT);
  const [paying, setPaying] = useState(false);
  const title = what.kind === "item" ? what.item.title : what.plan.title;

  const back = () => {
    checkout.clearError();
    setPaying(false);
  };
  if (paying && what.kind === "item") {
    return <PayDialog item={what.item} checkout={checkout} onClose={onClose} gift={{ details: gift, onBack: back }} />;
  }
  return (
    <GiftShell title={paying ? "ادفع وأرسل الهدية" : "أهدِها لشخص تحبه"} busy={checkout.busy} onClose={onClose}>
      {paying && what.kind === "plan" ? (
        <PlanPayment plan={what.plan} gift={gift} checkout={checkout} onBack={back} />
      ) : (
        <RecipientForm
          product={title}
          period={what.kind === "plan" ? periodText(what.plan.interval) : null}
          gift={gift}
          onChange={setGift}
          ownEmail={user?.email ?? null}
          onDone={() => setPaying(true)}
        />
      )}
      {paying ? <CheckoutRedirectOverlay phase={checkout.phase} checkoutUrl={checkout.checkoutUrl} onCancel={checkout.cancel} preparingText="جارٍ تجهيز هديتك…" /> : null}
    </GiftShell>
  );
}

function GiftShell({ title, busy, onClose, children }: { title: string; busy: boolean; onClose: () => void; children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);
  // Nothing closes the dialog while the order is being prepared: the redirect follows.
  const close = () => {
    if (!busy) onClose();
  };
  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      aria-labelledby={titleId}
      className="m-auto max-h-[calc(100svh-1rem)] w-[min(32rem,calc(100vw-1rem))] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-panel border border-line-strong bg-surface p-0 text-fg backdrop:bg-ink/70"
    >
      <div className="flex flex-col gap-5 p-5 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="m-0 flex items-center gap-3 text-2xl leading-9 font-bold">
            <Gift aria-hidden="true" className="size-6 shrink-0 fill-none text-accent" />
            {title}
          </h2>
          <button type="button" onClick={close} disabled={busy} aria-label="إغلاق" className="ma-btn ma-btn--bare ma-btn--icon size-11 shrink-0">
            <X aria-hidden="true" className="size-5 fill-none" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

type RecipientFormProps = {
  product: string;
  period: string | null;
  gift: GiftDetails;
  onChange: (gift: GiftDetails) => void;
  ownEmail: string | null;
  onDone: () => void;
};

function RecipientForm({ product, period, gift, onChange, ownEmail, onDone }: RecipientFormProps) {
  const id = useId();
  const [errors, setErrors] = useState<GiftErrors>({});
  const set = (key: keyof GiftDetails) => (event: { target: { value: string } }) => {
    onChange({ ...gift, [key]: event.target.value });
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = giftErrors(gift, ownEmail);
    setErrors(found);
    const first = (["recipientName", "recipientEmail"] as const).find((key) => found[key]);
    if (first) document.getElementById(`${id}-${first}`)?.focus();
    else onDone();
  };
  const emailHint = "نرسل الهدية إلى هذا البريد فور اكتمال الدفع.";
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <p className="m-0 leading-7 text-fg-muted">
        هديتك: <strong className="text-fg">{product}</strong>
        {period ? ` · ${period}` : null}
      </p>
      <Field id={`${id}-recipientName`} label="اسم من تهديه" required error={errors.recipientName}>
        <input
          id={`${id}-recipientName`}
          className="ma-input"
          autoComplete="off"
          maxLength={MAX_NAME}
          value={gift.recipientName}
          onChange={set("recipientName")}
          {...describedBy(`${id}-recipientName`, errors.recipientName)}
        />
      </Field>
      <Field id={`${id}-recipientEmail`} label="بريده الإلكتروني" required error={errors.recipientEmail} hint={emailHint}>
        <input
          id={`${id}-recipientEmail`}
          type="email"
          dir="ltr"
          inputMode="email"
          className="ma-input"
          autoComplete="off"
          maxLength={320}
          value={gift.recipientEmail}
          onChange={set("recipientEmail")}
          {...describedBy(`${id}-recipientEmail`, errors.recipientEmail, emailHint)}
        />
      </Field>
      <div>
        <Field id={`${id}-message`} label="رسالة منك" optional>
          <textarea
            id={`${id}-message`}
            className="ma-input min-h-24 resize-y"
            rows={3}
            maxLength={MAX_MESSAGE}
            placeholder="اكتب له كلمة من القلب"
            value={gift.message}
            onChange={set("message")}
            aria-describedby={`${id}-count`}
          />
        </Field>
        <CharCounter id={`${id}-count`} length={gift.message.length} max={MAX_MESSAGE} />
      </div>
      <Field id={`${id}-senderName`} label="توقيعك على الهدية" optional hint="إن تركته فارغاً كتبنا اسمك في حسابك.">
        <input
          id={`${id}-senderName`}
          className="ma-input"
          autoComplete="off"
          maxLength={MAX_NAME}
          value={gift.senderName}
          onChange={set("senderName")}
          aria-describedby={`${id}-senderName-hint`}
        />
      </Field>
      <EmailPreview product={product} period={period} gift={gift} />
      <button type="submit" className="ma-btn ma-btn--primary ma-btn--lg ma-btn--block gap-2">
        التالي: الدفع
        <ArrowLeft aria-hidden="true" className="size-5 fill-none" />
      </button>
    </form>
  );
}

/** The opening of the e-mail (`gift_received_email.html.j2`); staff can edit the real one in the e-mail studio. */
function EmailPreview({ product, period, gift }: { product: string; period: string | null; gift: GiftDetails }) {
  const user = useAuthStore((state) => state.user);
  const sender = gift.senderName.trim() || user?.full_name?.split("@")[0].trim() || "اسمك";
  // Links never reach the recipient: the backend removes them (`clean_words`).
  const message = gift.message.replace(/(?:https?:\/\/|www\.)\S+/gi, "").trim();
  return (
    <section aria-label="معاينة رسالة الهدية" className="flex flex-col gap-2 rounded-panel border border-dashed border-line-strong bg-surface-alt p-4 text-sm leading-7">
      <p className="m-0 text-fg-muted">هكذا تصله الرسالة</p>
      <p className="m-0 text-base font-bold wrap-anywhere">وصلتك هدية من {sender} 🎁</p>
      <p className="m-0 wrap-anywhere">مرحبًا {gift.recipientName.trim() || "…"}،</p>
      <p className="m-0">
        هناك من فكّر فيك اليوم واختار لك شيئًا يبقى أثره: <strong>{product}</strong>
        {period ? ` (${period})` : null}.
      </p>
      {message ? <p className="m-0 whitespace-pre-line wrap-anywhere">«{message}»</p> : null}
      <p className="m-0">هديتك بانتظارك، ويبدأ وقتها من لحظة قبولك لها.</p>
    </section>
  );
}

/** A gifted plan: one card payment for one period. Nothing is charged again, to either person. */
function PlanPayment({ plan, gift, checkout, onBack }: { plan: PlanVM; gift: GiftDetails; checkout: GiftDialogProps["checkout"]; onBack: () => void }) {
  const coupon = usePlanCoupon(plan, { beforePaying: true });
  const full = Math.round(plan.amount * (100 + plan.taxPercent)) / 100;
  const total = coupon.applied ? Number(coupon.applied.total) : full;
  return (
    <div className="flex flex-col gap-5">
      <GiftSummary gift={gift} onEdit={onBack} disabled={checkout.busy} />
      <div className="flex items-baseline justify-between gap-4">
        <p className="m-0 min-w-0 font-bold">
          {plan.title} · {periodText(plan.interval)}
        </p>
        <span className="flex shrink-0 flex-wrap items-baseline justify-end gap-x-2" dir="ltr">
          {total < full ? <del className="text-sm text-fg-muted">{formatMoney(full)}</del> : null}
          <span className="text-xl font-bold">{formatMoney(total)}</span>
        </span>
      </div>
      <PlanCoupon state={coupon} oneTime />
      <FormError message={checkout.error} />
      <button
        type="button"
        disabled={checkout.busy || coupon.checking}
        aria-busy={checkout.busy}
        onClick={() => void checkout.start({ mode: "gift", item: { productId: plan.productId }, gift, couponCode: coupon.appliedCode })}
        className={cn("ma-btn ma-btn--primary ma-btn--lg ma-btn--block gap-2", checkout.busy && "is-loading")}
      >
        <Lock aria-hidden="true" className="size-5 fill-none" />
        ادفع بالبطاقة · <span dir="ltr">{formatMoney(total)}</span>
      </button>
      <p className="m-0 text-sm leading-6 text-fg-muted">
        دفعة واحدة لمدة {periodText(plan.interval)} دون تجديد تلقائي، وتبدأ المدة عندما يقبل الهدية. تتم عملية الدفع في صفحة Stripe الآمنة.
      </p>
    </div>
  );
}
