import { Award, BookOpen, CalendarCheck, Clock, Info, Layers, MonitorSmartphone, PiggyBank } from "lucide-react";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/ui/button";
import { BuyNowButton } from "@/features/checkout/components/buy-now-button";
import { routes } from "@/config/routes";
import { formatCount } from "@/lib/format";

import { compositionLabel } from "../model/mappers";
import type { BundleDetailVM } from "../model/types";

const LESSON_FORMS = { one: "درس واحد", two: "درسان", few: "دروس", many: "درساً" };

/**
 * Price, savings and what's included. The cart only knows legacy items for now, so the call to
 * action signs the learner up and comes back here; checkout for bundles follows with the pricing API.
 */
export function BundlePurchaseCard({ bundle, share }: { bundle: BundleDetailVM; share?: ReactNode }) {
  const { price, savings } = bundle;
  const items = compositionLabel(bundle.composition);
  const facts = [
    items ? { icon: Layers, label: items } : null,
    bundle.duration ? { icon: Clock, label: `${bundle.duration} من المحتوى` } : null,
    bundle.lessonCount > 0 ? { icon: BookOpen, label: formatCount(bundle.lessonCount, LESSON_FORMS) } : null,
    bundle.access ? { icon: CalendarCheck, label: bundle.access } : null,
    { icon: MonitorSmartphone, label: "من الهاتف أو الحاسوب" },
    { icon: Award, label: "شهادة إتمام لكل برنامج" },
  ].filter((fact) => fact !== null);

  return (
    <aside aria-label="الاشتراك في الحزمة" className="overflow-hidden rounded-panel border border-line-strong bg-surface">
      <div className="p-6 lg:short:p-5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums">
          {price.current ? (
            <>
              {price.original ? <span className="sr-only">السعر بعد الخصم</span> : null}
              <span dir="ltr" className="text-4xl font-bold lg:short:text-3xl">
                {price.current}
              </span>
            </>
          ) : (
            <span className="text-lg font-bold">السعر متاح عند الاشتراك</span>
          )}
          {price.original ? (
            <>
              <span className="sr-only">بدلاً من</span>
              <del dir="ltr" className="text-lg text-fg-muted">
                {price.original}
              </del>
            </>
          ) : null}
        </div>

        {savings ? (
          <p className="m-0 mt-4 flex items-start gap-3 bg-surface-alt p-3 text-sm leading-6">
            <PiggyBank aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-accent" />
            <span>
              <strong>
                وفّر <span dir="ltr">{savings.amount}</span> ({savings.percent}٪)
              </strong>{" "}
              مع عرض الحزمة لفترة محدودة
            </span>
          </p>
        ) : null}

        <div className="mt-5 lg:short:mt-4">
          {bundle.priceAmount !== null && bundle.priceAmount > 0 ? (
            // Card (Stripe) or Tamara, through the same "buy now" dialog as every other product. The
            // shop only keys legacy kinds, so the bundle travels as a package-kind item with its own
            // catalog product id, which is all checkout reads.
            <BuyNowButton
              item={{
                key: `bundle:${bundle.slug}`,
                kind: "package",
                id: 0,
                slug: bundle.slug,
                productId: bundle.productId,
                title: bundle.title,
                href: bundle.href,
                image: bundle.image,
                priceAmount: bundle.priceAmount,
              }}
            />
          ) : (
            <>
              <ButtonLink href={routes.registerThen(bundle.href)} block>
                اشترك في الحزمة
              </ButtonLink>
              <p className="m-0 mt-3 flex items-start gap-2 text-sm leading-6 text-fg-muted">
                <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                السعر متاح عند الاشتراك. أنشئ حسابك الآن وسنعيدك إلى هذه الصفحة.
              </p>
            </>
          )}
        </div>
        {share ? <div className="mt-3">{share}</div> : null}

        <h2 className="m-0 mt-8 text-sm font-bold lg:short:mt-5">تشمل الحزمة</h2>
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
