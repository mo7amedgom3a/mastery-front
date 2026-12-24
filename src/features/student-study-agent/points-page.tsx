"use client";

import { useQuery } from "@tanstack/react-query";
import { Coins, GraduationCap, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { Money } from "@/components/shop/money";
import { AppLink } from "@/components/ui/app-link";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { useStartCheckout } from "@/features/checkout/api/use-start-checkout";
import { CheckoutRedirectOverlay } from "@/features/checkout/components/checkout-redirect-overlay";
import { studyQueries, type StudyPacks, type StudyPoints } from "@/lib/api/study";
import { cn } from "@/lib/cn";
import { formatDate, formatNumber, fromMinor } from "@/lib/format";

import { pointsText, usePoints } from "./model/points";

/** Buy a pack of points: what is left, the packs, and the total with VAT before the payment page opens. */
export function PointsPage() {
  const points = usePoints();
  const packs = useQuery(studyQueries.packs());
  if (packs.isPending) return <Skeleton className="h-80" />;
  if (packs.isError) {
    return (
      <EmptyState
        icon={TriangleAlert}
        title="تعذّر تحميل الحزم"
        action={
          <Button variant="secondary" onClick={() => void packs.refetch()}>
            حاول مجددًا
          </Button>
        }
      >
        تحقّق من اتصالك ثم حاول مجددًا.
      </EmptyState>
    );
  }
  if (!packs.data.packs.length) {
    return (
      <EmptyState icon={Coins} title="شراء النقاط غير متاح الآن" action={<ButtonLink href={routes.studentMasteryAi()}>افتح ماستري الذكي</ButtonLink>}>
        يمكنك متابعة استخدام ماستري الذكي ضمن حدودك اليومية.
      </EmptyState>
    );
  }
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      {points ? <Balance points={points} /> : null}
      {packs.data.can_buy ? (
        <Packs offer={packs.data} />
      ) : (
        <EmptyState icon={GraduationCap} title="تحتاج إلى دورة أولًا" action={<ButtonLink href={routes.search}>تصفّح الدورات</ButtonLink>}>
          تُستخدم النقاط مع دورات تملكها أو ضمن اشتراكك. ابدأ دورة ثم عد لشراء النقاط.
        </EmptyState>
      )}
    </div>
  );
}

function Balance({ points }: { points: StudyPoints }) {
  return (
    <section aria-labelledby="points-balance" className="flex flex-col gap-1">
      <h2 id="points-balance" className="m-0 text-base font-normal text-fg-muted">
        رصيدك الآن
      </h2>
      <p className="m-0 text-3xl leading-[1.4] font-bold tabular-nums">{pointsText(points.total)}</p>
      <p className="m-0 text-sm leading-6 text-fg-muted tabular-nums">
        {points.plan ? "من باقتك" : "مجانية"} هذا الشهر: {formatNumber(points.monthly)} من {formatNumber(points.month_total)}
        {points.refills_at ? `، وتتجدد في ${formatDate(points.refills_at)}` : ""}.{points.purchased > 0 ? ` نقاط اشتريتها: ${formatNumber(points.purchased)}.` : ""}
      </p>
    </section>
  );
}

function Packs({ offer }: { offer: StudyPacks }) {
  const checkout = useStartCheckout();
  const [picked, setPicked] = useState(offer.packs[0].pack_id);
  const pack = offer.packs.find((item) => item.pack_id === picked) ?? offer.packs[0];
  const money = (minor: number, className?: string) => <Money amount={fromMinor(minor)} currency={offer.currency_code} className={className} />;
  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void checkout.start({ mode: "points", packId: pack.pack_id });
      }}
    >
      <fieldset disabled={checkout.busy} className="m-0 grid gap-3 border-0 p-0 sm:grid-cols-3">
        <legend className="mb-3 p-0 text-xl font-bold">اختر حزمة</legend>
        {offer.packs.map((item) => (
          <label
            key={item.pack_id}
            className={cn(
              "flex cursor-pointer items-center justify-between gap-2 rounded-panel border p-4 has-focus-visible:outline-2 has-focus-visible:outline-focus sm:flex-col sm:items-start",
              item.pack_id === pack.pack_id ? "border-fg bg-(--fill-soft) ring-1 ring-fg" : "border-line hover:border-fg",
            )}
          >
            <input type="radio" name="points-pack" value={item.pack_id} checked={item.pack_id === pack.pack_id} onChange={() => setPicked(item.pack_id)} className="sr-only" />
            <span className="text-lg font-bold tabular-nums">{pointsText(item.points)}</span>
            {money(item.price_minor, "text-fg-muted")}
          </label>
        ))}
      </fieldset>

      <dl aria-live="polite" className="m-0 flex flex-col gap-2 rounded-panel border border-line p-4 text-sm">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-fg-muted">{pointsText(pack.points)}</dt>
          <dd className="m-0">{money(pack.price_minor)}</dd>
        </div>
        {pack.tax_minor > 0 ? (
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-fg-muted">
              ضريبة القيمة المضافة ({formatNumber(offer.tax_percent)}%)
            </dt>
            <dd className="m-0">{money(pack.tax_minor)}</dd>
          </div>
        ) : null}
        <div className="flex items-baseline justify-between gap-4 border-t border-line pt-2 text-base font-bold">
          <dt>الإجمالي</dt>
          <dd className="m-0">{money(pack.total_minor)}</dd>
        </div>
        {pack.total_sar ? <p className="m-0 text-fg-muted tabular-nums">نحو {formatNumber(pack.total_sar)} ريال سعودي، للعلم فقط. قد يختلف المبلغ في صفحة الدفع حسب سعر الصرف.</p> : null}
      </dl>

      <ul className="m-0 flex list-disc flex-col gap-1 ps-5 text-sm leading-6 text-fg-muted">
        <li>صالحة 12 شهرًا من الشراء، وتُستخدم بعد نقاط الشهر.</li>
        <li>تستطيع إعادة الحزمة كاملة خلال {formatNumber(offer.refund_days)} يومًا إذا لم تستخدم أي نقطة منها.</li>
        <li>للاستخدام في ماستري الذكي فقط، ولا تُحوّل إلى حساب آخر.</li>
      </ul>

      {checkout.error ? (
        <p role="alert" className="m-0 text-sm font-semibold text-danger">
          {checkout.error}
        </p>
      ) : null}
      <div className="flex flex-col items-start gap-2">
        <Button type="submit" size="lg" disabled={checkout.busy} aria-busy={checkout.busy} className="max-sm:w-full">
          {checkout.busy ? "نفتح صفحة الدفع…" : <>ادفع {money(pack.total_minor)} بالبطاقة</>}
        </Button>
        <p className="m-0 text-[13px] leading-5 text-fg-muted">
          بالدفع توافق على <AppLink href={routes.pointsTerms} className="ma-link">شروط النقاط</AppLink>.
        </p>
      </div>
      <CheckoutRedirectOverlay phase={checkout.phase} checkoutUrl={checkout.checkoutUrl} onCancel={checkout.cancel} />
    </form>
  );
}
