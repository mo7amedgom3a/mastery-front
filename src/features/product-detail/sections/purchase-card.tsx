import { Award, BookOpen, CalendarCheck, Clock, Gift, MonitorSmartphone } from "lucide-react";

import { AppLink } from "@/components/ui/app-link";
import { purchaseActionsFor } from "@/components/shop/card-actions-for";
import { ActiveCouponChip } from "@/features/announcements/components/active-coupon-chip";
import { PriceHeadline } from "@/features/promotions/components/auto-price";
import { ProductPlanOffer } from "@/features/subscriptions/components/plan-offer-card";
import type { OfferPlan } from "@/features/subscriptions/model/plan-offer";
import { formatCount } from "@/lib/format";

import { kindLabel, recordingCopy } from "../content/copy";
import type { ProductDetailVM, RecordingOfVM } from "../model/types";

const LESSON_FORMS = { one: "درس واحد", two: "درسان", few: "دروس", many: "درساً" };
const FREE_LESSON_FORMS = { one: "درس مجاني", two: "درسان مجانيان", few: "دروس مجانية", many: "درساً مجانياً" };

/** What buyers of a recording should know first: it stands alone, and where the live cohorts are. */
function SoldSeparatelyNote({ recordingOf }: { recordingOf: RecordingOfVM | null }) {
  return (
    <div className="mt-4 rounded-control border border-line bg-surface-alt px-4 py-3 text-sm leading-6">
      <p className="m-0">{recordingCopy.soldAlone}</p>
      {recordingOf?.href ? (
        <p className="m-0 mt-1 text-fg-muted">
          {recordingCopy.live}{" "}
          <AppLink href={recordingOf.href} className="font-medium text-accent">
            {recordingCopy.liveLink}
          </AppLink>
        </p>
      ) : null}
    </div>
  );
}

/**
 * Price, cart/wishlist controls and what's included. Sticky beside the content on large screens.
 * `offerPlans`: the plans to compare with the price ("subscribe instead"); none, no comparison.
 */
export function PurchaseCard({
  product,
  preview = false,
  offerPlans = [],
}: {
  product: ProductDetailVM;
  preview?: boolean;
  offerPlans?: readonly OfferPlan[];
}) {
  const { price } = product;
  const facts = [
    product.duration ? { icon: Clock, label: `${product.duration} من المحتوى` } : null,
    product.lessonCount > 0 ? { icon: BookOpen, label: formatCount(product.lessonCount, LESSON_FORMS) } : null,
    product.freeLessonCount > 0
      ? { icon: Gift, label: `منها ${formatCount(product.freeLessonCount, FREE_LESSON_FORMS)}` }
      : null,
    { icon: CalendarCheck, label: product.recordingOf ? `مشاهدة غير محدودة ${product.recordingOf.access}` : "وصول غير محدود لمدة عام" },
    { icon: MonitorSmartphone, label: "من الهاتف أو الحاسوب" },
    { icon: Award, label: product.recordingOf ? recordingCopy.certificate : "شهادة إتمام معتمدة" },
  ].filter((fact) => fact !== null);

  return (
    // `lg:short:` — beside the content on a short viewport, tighter spacing so the whole card fits.
    <aside
      aria-label={`${product.soldSeparately ? "شراء" : "الاشتراك في"} ${kindLabel[product.kind]}`}
      className="overflow-hidden rounded-panel border border-line-strong bg-surface"
    >
      {/* No cover image: the card opens on the price. */}
      <div className="p-6 lg:short:p-5">
        <PriceHeadline price={price} />

      <div className="mt-5 lg:short:mt-4">
        {preview ? (
          <div className="rounded-control border border-line bg-surface-alt py-3 px-4 text-center text-sm font-medium text-fg-muted">
            معاينة المتجر — أزرار الشراء معطّلة
          </div>
        ) : (
          purchaseActionsFor(product.kind, {
            id: product.id,
            title: product.title,
            href: product.href,
            image: product.image,
            price: product.price,
            priceAmount: product.priceAmount,
          })
        )}
      </div>
      {product.soldSeparately ? <SoldSeparatelyNote recordingOf={product.recordingOf} /> : null}
      {!preview && !price.free && !product.soldSeparately ? <ActiveCouponChip kind={product.kind} id={product.id} /> : null}
      {!preview && offerPlans.length > 0 && !product.soldSeparately ? (
        <ProductPlanOffer kind={product.kind} id={product.id} amount={product.priceAmount} plans={offerPlans} className="mt-5 lg:short:mt-4" />
      ) : null}

      <h2 className="m-0 mt-8 text-sm font-bold lg:short:mt-5">{product.soldSeparately ? "يشمل الشراء" : "يشمل الاشتراك"}</h2>
      <ul className="m-0 mt-3 grid list-none gap-3 p-0 text-[15px] lg:short:gap-2">
        {facts.map(({ icon: Icon, label }) => (
          <li key={label} className="flex items-center gap-3">
            <Icon aria-hidden="true" className="size-5 shrink-0 text-accent" />
            {label}
          </li>
        ))}
      </ul>
      </div>
    </aside>
  );
}
