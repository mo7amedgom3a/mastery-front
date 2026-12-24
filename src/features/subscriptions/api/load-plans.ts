import "server-only";

import { cache } from "react";

import { listSubscriptionFaqs, listSubscriptionFeatures, getSubscriptionPlan, listSubscriptionPlans } from "@/lib/api/subscriptions";
import { ApiError } from "@/lib/api/client";
import { cachedRead } from "@/lib/api/server-cache";

import { toOfferPlans, type OfferPlan } from "../model/plan-offer";
import { toCatalogFeatureVM, toPlanVM, type CatalogFeatureVM, type PlanVM } from "../model/plans";

/** Seconds a plans page is served from cache; admin edits show up within this window. */
export const SUBSCRIPTIONS_REVALIDATE_SECONDS = 120;
const read = cachedRead(SUBSCRIPTIONS_REVALIDATE_SECONDS, ["subscriptions"]);

export type SubscriptionFaqVM = { question: string; answer: string };

export type PricingPageData = { plans: PlanVM[]; catalog: CatalogFeatureVM[] };

/** The questions customers ask about the subscriptions. Empty when the API is down: the section is not shown. */
export const loadSubscriptionFaqs = cache(async (): Promise<SubscriptionFaqVM[]> => {
  try {
    return (await listSubscriptionFaqs(read)).map((faq) => ({ question: faq.question, answer: faq.answer }));
  } catch (error) {
    console.error("[api] subscription faqs request failed", error);
    return [];
  }
});

/** Published plans and the feature catalog. Empty when the API is down, so the page still renders. */
export const loadPricingPage = cache(async (): Promise<PricingPageData> => {
  const [plans, features] = await Promise.allSettled([listSubscriptionPlans({}, read), listSubscriptionFeatures(read)]);
  if (plans.status === "rejected") console.error("[api] subscription plans request failed", plans.reason);
  return {
    plans: plans.status === "fulfilled" ? plans.value.map(toPlanVM) : [],
    catalog: features.status === "fulfilled" ? features.value.map(toCatalogFeatureVM) : [],
  };
});

/** The product pages' own refresh window: a shorter read here would make every one of them re-render more often. */
const OFFER_REVALIDATE_SECONDS = 300;
const offerRead = cachedRead(OFFER_REVALIDATE_SECONDS, ["subscriptions"]);

/** The plans behind "subscribe instead" on product pages, the cart and the learning path. Empty when the API is down: no offer shows. */
export const loadOfferPlans = cache(async (): Promise<OfferPlan[]> => {
  try {
    return toOfferPlans((await listSubscriptionPlans({ audience_type: "individual" }, offerRead)).map(toPlanVM));
  } catch (error) {
    console.error("[api] offer plans request failed", error);
    return [];
  }
});

/** One published plan, or null when it doesn't exist (or isn't published). */
export const loadPlan = cache(async (slug: string): Promise<PlanVM | null> => {
  try {
    return toPlanVM(await getSubscriptionPlan(slug, read));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
});
