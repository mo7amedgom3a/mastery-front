"use client";

import { TicketPercent } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import type { Pricing } from "@/lib/pricing";

import { couponEndsAt, couponValueText, type AutoDiscount } from "../model/auto-coupons";
import { useAutoPrice } from "./auto-coupons-context";

/**
 * The storefront's prices. Each one shows the automatic coupon by itself: the price it gives, and the price it
 * replaces struck through. Client components, so a coupon that ends (or was used up) drops off without a reload.
 */

function Struck({ value, className }: { value: string | null; className: string }) {
  if (!value) return null;
  return (
    <>
      <span className="sr-only">بدلاً من</span>
      <del dir="ltr" className={className}>
        {value}
      </del>
    </>
  );
}

/** A product card's price: the current one, with the one it replaces beside it; "مجاني" for free items. */
export function PriceTag({ price: given }: { price?: Pricing | null }) {
  return given ? <CardPrice given={given} /> : <span className="min-h-7" />;
}

function CardPrice({ given }: { given: Pricing }) {
  const { price } = useAutoPrice(given);
  const original = <Struck value={price.original} className="text-sm font-medium text-fg-muted line-through" />;
  if (price.free) {
    return (
      <span className="flex min-h-7 items-center gap-2 tabular-nums">
        <span className="ma-tag ma-tag--green font-bold">مجاني</span>
        {original}
      </span>
    );
  }
  if (!price.current) return <span className="min-h-7" />;
  return (
    <span className="flex min-h-7 flex-wrap items-baseline gap-x-2 tabular-nums">
      {price.original ? <span className="sr-only">السعر بعد الخصم</span> : null}
      <span dir="ltr" className="text-lg font-bold">
        {price.current}
      </span>
      {original}
    </span>
  );
}

/** "خصم 35% مُطبّق تلقائيًا، حتى 11 يناير 2027". */
export function AutoDiscountNote({ applied, className }: { applied: AutoDiscount; className?: string }) {
  const { coupon } = applied;
  const ends = couponEndsAt(coupon);
  return (
    <p className={cn("m-0 flex items-start gap-2 text-sm leading-6 font-bold text-accent", className)}>
      <TicketPercent aria-hidden="true" className="mt-1 size-4 shrink-0" />
      <span>
        خصم <bdi dir="ltr">{couponValueText(coupon)}</bdi> مُطبّق تلقائيًا
        {ends ? <span className="font-normal text-fg-muted">، حتى {formatDate(new Date(ends).toISOString())}</span> : null}
      </span>
    </p>
  );
}

/** The big price that opens a course, diploma, package or bundle purchase card. */
export function PriceHeadline({ price: given, freeLabel = "مجاني" }: { price: Pricing; freeLabel?: string }) {
  const { price, applied } = useAutoPrice(given);
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums">
        {price.free ? (
          <span className="ma-tag ma-tag--green text-base font-bold">{freeLabel}</span>
        ) : price.current ? (
          <>
            {price.original ? <span className="sr-only">السعر بعد الخصم</span> : null}
            <span dir="ltr" className="text-4xl font-bold lg:short:text-3xl">
              {price.current}
            </span>
          </>
        ) : (
          <span className="text-lg font-bold">السعر متاح عند الاشتراك</span>
        )}
        <Struck value={price.original} className="text-lg text-fg-muted" />
      </div>
      {applied ? <AutoDiscountNote applied={applied} className="mt-2" /> : null}
    </>
  );
}

/**
 * A price inside other copy (live programs, the sticky buy bars). `children` says the full price another way
 * (e.g. in riyals), so it is left out while a coupon lowers the price.
 */
export function AutoPrice({ price: given, className, struckClassName = "text-sm font-normal text-fg-muted", children }: { price: Pricing; className?: string; struckClassName?: string; children?: ReactNode }) {
  const { price, applied } = useAutoPrice(given);
  if (!price.current) return null;
  return (
    <>
      {price.original ? <span className="sr-only">السعر بعد الخصم</span> : null}
      <span dir="ltr" className={className}>
        {price.current}
      </span>
      {price.original ? " " : null}
      <Struck value={price.original} className={struckClassName} />
      {applied ? null : children}
    </>
  );
}
