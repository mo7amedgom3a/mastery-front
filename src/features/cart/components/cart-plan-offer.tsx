"use client";

import { PlanOfferCard, programCount, useDiscountedPlans } from "@/features/subscriptions/components/plan-offer-card";
import { offerForCart, type OfferPlan } from "@/features/subscriptions/model/plan-offer";
import { siteConfig } from "@/config/site";
import type { Quote } from "@/lib/shop/contract";
import { useSubscriberState } from "@/lib/shop/use-active-subscription";

/** "Subscribe instead" for the whole cart, from the quote on screen. It never changes the cart. */
export function CartPlanOffer({ quote, plans, className }: { quote: Quote | undefined; plans: readonly OfferPlan[]; className?: string }) {
  const discounted = useDiscountedPlans(plans);
  // Plan prices are in the site currency: nothing to compare with a cart in another one.
  const comparable = quote && quote.totals.currency.toUpperCase() === siteConfig.currency;
  const offer = comparable
    ? offerForCart(
        quote.lines.map(({ item, unitAmount, discountAmount }) => ({ kind: item.kind, id: item.id, title: item.title, unitAmount, discountAmount })),
        discounted,
      )
    : null;
  const subscriber = useSubscriberState(offer !== null);
  if (!offer || subscriber !== "none") return null;
  const partial = offer.excluded.length > 0;
  return (
    <PlanOfferCard
      offer={offer}
      subject={{
        surface: "cart",
        name: partial ? "برامج سلتك المشمولة" : "سلتك",
        detail: programCount(offer.coveredCount),
        included: offer.coveredCount === 1 ? "برنامجك وكل المكتبة" : "كل هذه البرامج وكل المكتبة",
      }}
      className={className}
    />
  );
}
