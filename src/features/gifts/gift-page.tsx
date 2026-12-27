"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Gift, PartyPopper } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-field";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { requestSignIn } from "@/features/auth/sign-in-gate/store";
import { ApiError } from "@/lib/api/client";
import { acceptGift, previewGift, type AcceptedGift, type GiftPreview } from "@/lib/api/gifts";
import { useAuthStore } from "@/lib/auth/store";
import { celebrate } from "@/lib/celebrate";
import { stashedGiftToken } from "@/lib/gift-link";
import { refreshOwnedProducts } from "@/lib/shop/use-owned-products";

import { periodText } from "./model/gift-form";

function refusal(error: unknown): string {
  if (error instanceof ApiError) {
    const detail = error.details.detail as { code?: string } | string | undefined;
    const code = typeof detail === "object" ? detail?.code : undefined;
    const text: Record<string, string> = {
      own_gift: "هذه هدية أرسلتها أنت. يفتحها الشخص الذي اخترته من حسابه.",
      already_accepted: "فُتحت هذه الهدية من قبل.",
      already_owned: "لديك هذا المنتج الآن. احتفظ بالرابط: تستطيع قبول الهدية بعد انتهاء وصولك الحالي.",
      live_subscription: "لديك اشتراك فعّال الآن. احتفظ بالرابط: تستطيع قبول الهدية بعد انتهائه.",
      unavailable: "لم تعد هذه الهدية متاحة. يمكنك سؤال من أرسلها إليك.",
    };
    if (code && text[code]) return text[code];
    if (error.status === 429) return "محاولات كثيرة في وقت قصير. انتظر قليلاً ثم حاول مجدداً.";
  }
  return "تعذّر فتح الهدية الآن. حاول مرة أخرى بعد قليل.";
}

const never = () => () => undefined;

/** `token`: from the link; once the address bar is cleaned (`gift-link.ts`), this tab's copy. */
export function GiftPage({ token: linked }: { token: string | null }) {
  const stashed = useSyncExternalStore(never, stashedGiftToken, () => null);
  const token = linked ?? stashed;
  /** Who is signed in is known (never on the server): the preview says whether this is their gift. */
  const known = useAuthStore((state) => state.status === "authenticated" || state.status === "unauthenticated");
  const customerId = useAuthStore((state) => state.user?.customer_id ?? null);
  const preview = useQuery({
    // The token stays out of the key: keys show up in dev tools and error reports.
    queryKey: ["gift", "preview", customerId],
    queryFn: ({ signal }) => previewGift(token!, { signal }),
    enabled: known && token !== null,
    retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
  });
  const accept = useMutation({
    mutationFn: () => acceptGift(token!),
    onSuccess: () => {
      void refreshOwnedProducts();
      void celebrate();
    },
    onError: () => void preview.refetch(),
  });

  if (accept.data) return <Opened gift={accept.data} />;
  const invalid = preview.error instanceof ApiError && (preview.error.status === 404 || preview.error.status === 422);
  if ((known && !token) || invalid) {
    return (
      <Card title="رابط الهدية غير صحيح" action={<HomeLink />}>
        <p className="m-0">افتح الهدية من الزر في آخر رسالة وصلتك. إن صُحّح بريدك بعد إرسالها، فالرابط الأحدث هو الذي يعمل.</p>
      </Card>
    );
  }
  if (preview.isError) {
    return (
      <Card title="تعذّر عرض هديتك" action={<Button variant="primary" onClick={() => void preview.refetch()}>أعد المحاولة</Button>}>
        <p className="m-0">تحقّق من اتصالك ثم حاول مجدداً. هديتك محفوظة.</p>
      </Card>
    );
  }
  if (!preview.data) {
    return (
      <div role="status" className="mx-auto w-full max-w-2xl">
        <span className="sr-only">جارٍ فتح هديتك…</span>
        <Skeleton className="h-96" />
      </div>
    );
  }
  return (
    <Invitation
      gift={preview.data}
      busy={accept.isPending}
      error={accept.error ? refusal(accept.error) : null}
      onAccept={() =>
        requestSignIn({
          title: "سجّل الدخول لقبول هديتك",
          lead: "نضيف الهدية إلى حسابك لتجدها من أي جهاز. إن لم يكن لديك حساب، أنشئ واحداً في دقيقة.",
          surface: "gift_accept",
          onSignedIn: () => accept.mutate(),
        })
      }
    />
  );
}

function Invitation({ gift, busy, error, onAccept }: { gift: GiftPreview; busy: boolean; error: string | null; onAccept: () => void }) {
  const period = periodText(gift.billing_interval);
  if (gift.status === "unavailable") {
    return (
      <Card title="لم تعد هذه الهدية متاحة" action={<HomeLink />}>
        <p className="m-0">يمكنك سؤال {gift.sender_name} عنها.</p>
      </Card>
    );
  }
  if (gift.status === "accepted") {
    return gift.accepted_by_me ? (
      <Card title="هذه الهدية في حسابك" action={<LearnLink type={gift.product_type} />}>
        <p className="m-0">
          قبلت «{gift.product_title}» من {gift.sender_name}. بالتوفيق!
        </p>
      </Card>
    ) : (
      <Card title="فُتحت هذه الهدية من قبل" action={<HomeLink />}>
        <p className="m-0">{gift.sent_by_me ? `وصلت هديتك إلى ${gift.recipient_name} وفُتحت.` : "إن قبلتها من حساب آخر، سجّل الدخول به لتجدها."}</p>
      </Card>
    );
  }
  return (
    <Card title={`وصلتك هدية من ${gift.sender_name}`}>
      <p className="m-0">مرحبًا {gift.recipient_name}، هناك من فكّر فيك اليوم واختار لك شيئًا يبقى أثره:</p>
      <p className="m-0 text-2xl leading-9 font-bold text-fg">
        {gift.product_title}
        {period ? <span className="block text-base font-medium text-fg-muted">اشتراك لمدة {period}</span> : null}
      </p>
      {gift.message ? (
        <blockquote className="m-0 w-full rounded-control bg-surface-alt p-5 text-fg">
          <p className="m-0 text-sm text-fg-muted">رسالة من {gift.sender_name}</p>
          <p className="m-0 mt-1 text-lg leading-8 whitespace-pre-line wrap-anywhere">«{gift.message}»</p>
        </blockquote>
      ) : null}
      <FormError message={error} />
      {gift.sent_by_me ? (
        <>
          <p className="m-0">أنت من أرسل هذه الهدية، وهي بانتظار {gift.recipient_name}.</p>
          <ButtonLink href={routes.studentGifts} variant="soft">
            هداياي
          </ButtonLink>
        </>
      ) : (
        <>
          <Button variant="primary" size="lg" block disabled={busy} aria-busy={busy} className={busy ? "is-loading" : undefined} onClick={onAccept}>
            {busy ? "نفتح هديتك…" : "قبول الهدية"}
          </Button>
          <p className="m-0 text-sm">
            يبدأ وقتها من لحظة قبولك{period ? "، وتنتهي وحدها دون أي دفعة منك" : ""}. تستطيع قبولها الآن أو لاحقاً من الرابط نفسه.
          </p>
        </>
      )}
    </Card>
  );
}

function Opened({ gift }: { gift: AcceptedGift }) {
  const plan = gift.product_type === "subscription";
  return (
    <Card icon={PartyPopper} title="هديتك صارت لك!" action={<LearnLink type={gift.product_type} />}>
      <p className="m-0" role="status">
        أضفنا «{gift.product_title}» إلى حسابك. {plan ? "كل ما يشمله الاشتراك مفتوح لك الآن." : "تستطيع البدء الآن أو متى أحببت."}
      </p>
    </Card>
  );
}

function LearnLink({ type }: { type: string }) {
  return (
    <ButtonLink href={type === "subscription" ? routes.studentSubscription : routes.studentAccess} variant="primary">
      {type === "subscription" ? "افتح اشتراكك" : "ابدأ التعلّم"}
    </ButtonLink>
  );
}

const HomeLink = () => (
  <ButtonLink href={routes.home} variant="primary">
    تصفّح ماستري أكاديمي
  </ButtonLink>
);

function Card({ icon: Icon = Gift, title, action, children }: { icon?: typeof Gift; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <article className="mx-auto flex w-full max-w-2xl flex-col items-start gap-5 rounded-panel border border-line-strong bg-surface p-6 leading-8 text-fg-muted md:p-10">
      <Icon aria-hidden="true" className="size-12 fill-none text-accent" />
      <h1 className="m-0 text-3xl leading-[1.4] font-bold wrap-anywhere text-fg">{title}</h1>
      {children}
      {action}
    </article>
  );
}
