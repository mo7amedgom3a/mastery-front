import { queryOptions } from "@tanstack/react-query";

import { apiRequest, type ApiRequestOptions } from "@/lib/api/client";
import { customerRequest, withAuthCookies, type AuthenticatedRequestOptions } from "@/lib/api/customers";
import type { PathParams, QueryParams, RequestBody, SuccessResponse } from "@/lib/api/operation-types";

/** Subscription plans (public) and the signed-in customer's subscriptions (`/api/v1/subscriptions`). */

type PlansOperation = "list_public_subscription_plans_api_v1_subscriptions_plans_get";
type PlanOperation = "get_public_subscription_plan_api_v1_subscriptions_plans__slug_or_id__get";
type FeaturesOperation = "list_public_subscription_features_api_v1_subscriptions_features_get";
type FaqsOperation = "list_public_subscription_faqs_api_v1_subscriptions_faqs_get";
type CheckoutOperation = "create_subscription_checkout_session_api_v1_subscriptions_checkout_post";
type MySubscriptionsOperation = "list_my_subscriptions_api_v1_subscriptions_me_get";
type MySubscriptionOperation = "get_my_subscription_detail_api_v1_subscriptions_me__subscription_id__get";
type PerksOperation = "my_consultation_perks_api_v1_subscriptions_me_perks_get";
type SelectionsOperation = "get_my_choose_x_selections_api_v1_subscriptions_me__subscription_id__selections_get";
type SelectOperation = "select_choose_x_course_api_v1_subscriptions_me__subscription_id__selections_post";
type ReplaceOperation = "replace_choose_x_course_api_v1_subscriptions_me__subscription_id__selections_replace_post";
type CancelOperation = "cancel_my_subscription_api_v1_subscriptions_me__subscription_id__cancel_post";
type ResumeOperation = "resume_my_subscription_api_v1_subscriptions_me__subscription_id__resume_post";
type RenewOperation = "renew_my_subscription_api_v1_subscriptions_me__subscription_id__renew_post";
type TeamLeadOperation = "save_team_lead_api_v1_subscriptions_team_leads_post";
type QuoteOperation = "quote_subscription_api_v1_subscriptions_quote_post";
type OnboardingContactOperation = "get_onboarding_contact_api_v1_subscriptions_onboarding_contact_get";
type LabPlansOperation = "plans_for_lab_api_v1_subscriptions_labs__lab_slug__plans_get";
type MyLabsOperation = "get_my_labs_api_v1_subscriptions_me__subscription_id__labs_get";
type SelectLabOperation = "select_my_lab_api_v1_subscriptions_me__subscription_id__labs_post";
type ReplaceLabOperation = "replace_my_lab_api_v1_subscriptions_me__subscription_id__labs_replace_post";

export type SubscriptionPlan = SuccessResponse<PlanOperation>;
export type SubscriptionPlansParams = QueryParams<PlansOperation>;
export type SubscriptionPlanFeature = NonNullable<SubscriptionPlan["features"]>[number];
export type SubscriptionPlanProduct = NonNullable<SubscriptionPlan["included_products"]>[number];
export type SubscriptionFeature = SuccessResponse<FeaturesOperation>[number];
export type SubscriptionFaq = SuccessResponse<FaqsOperation>[number];
export type SubscriptionPlanCoverage = NonNullable<SubscriptionPlan["coverage"]>[number];
export type SubscriptionCheckoutRequest = RequestBody<CheckoutOperation>;
export type SubscriptionCheckoutResponse = SuccessResponse<CheckoutOperation>;
export type SubscriptionRenewRequest = RequestBody<RenewOperation>;
export type MySubscription = SuccessResponse<MySubscriptionsOperation>[number];
export type MySubscriptionDetail = SuccessResponse<MySubscriptionOperation>;
export type ConsultationPerks = SuccessResponse<PerksOperation>;
export type ChooseXState = SuccessResponse<SelectionsOperation>;
export type TeamLeadRequest = RequestBody<TeamLeadOperation>;
export type TeamLead = SuccessResponse<TeamLeadOperation>;
export type SubscriptionQuoteRequest = RequestBody<QuoteOperation>;
export type SubscriptionQuote = SuccessResponse<QuoteOperation>;
/** The Mastery B2B person who contacts a company after it pays (company plans are onboarded, not self-picked). */
export type OnboardingContact = SuccessResponse<OnboardingContactOperation>;
/** Which interactive labs a plan opens: `all`, or `custom` (`included` for everyone + pick `allowance` from `selectable`). */
export type SubscriptionPlanLabs = NonNullable<SubscriptionPlan["labs"]>;
export type SubscriptionPlanLab = NonNullable<SubscriptionPlanLabs["included"]>[number];
/** A published plan that opens one lab (`/subscriptions?lab=…`). */
export type LabUnlockPlan = SuccessResponse<LabPlansOperation>[number];
/** A subscriber's lab picks: included labs, picks (swappable until started) and the pool still open. */
export type MyLabsState = SuccessResponse<MyLabsOperation>;
export type MyLabOption = NonNullable<MyLabsState["available"]>[number];
export type MyLabSelection = NonNullable<MyLabsState["selections"]>[number];
type SubscriptionId = PathParams<MySubscriptionOperation>["subscription_id"];

const subscriptionPaths = {
  plans: "/api/v1/subscriptions/plans",
  plan: "/api/v1/subscriptions/plans/{slug_or_id}",
  features: "/api/v1/subscriptions/features",
  faqs: "/api/v1/subscriptions/faqs",
  checkout: "/api/v1/subscriptions/checkout",
  quote: "/api/v1/subscriptions/quote",
  teamLeads: "/api/v1/subscriptions/team-leads",
  onboardingContact: "/api/v1/subscriptions/onboarding-contact",
  mine: "/api/v1/subscriptions/me",
  one: "/api/v1/subscriptions/me/{subscription_id}",
  perks: "/api/v1/subscriptions/me/perks",
  selections: "/api/v1/subscriptions/me/{subscription_id}/selections",
  replace: "/api/v1/subscriptions/me/{subscription_id}/selections/replace",
  cancel: "/api/v1/subscriptions/me/{subscription_id}/cancel",
  resume: "/api/v1/subscriptions/me/{subscription_id}/resume",
  renew: "/api/v1/subscriptions/me/{subscription_id}/renew",
  labPlans: "/api/v1/subscriptions/labs/{lab_slug}/plans",
  labs: "/api/v1/subscriptions/me/{subscription_id}/labs",
  replaceLab: "/api/v1/subscriptions/me/{subscription_id}/labs/replace",
} as const;

// ---------------------------------------------------------------- public (server reads)

export function listSubscriptionPlans(
  params?: SubscriptionPlansParams,
  options?: ApiRequestOptions,
): Promise<SuccessResponse<PlansOperation>> {
  return apiRequest("GET", subscriptionPaths.plans, { ...options, query: { lang: "ar", ...params } });
}

export function getSubscriptionPlan(slugOrId: string, options?: ApiRequestOptions): Promise<SubscriptionPlan> {
  return apiRequest("GET", subscriptionPaths.plan, {
    ...options,
    path: { slug_or_id: slugOrId },
    query: { lang: "ar" },
  });
}

export function listSubscriptionFeatures(options?: ApiRequestOptions): Promise<SubscriptionFeature[]> {
  return apiRequest("GET", subscriptionPaths.features, { ...options, query: { lang: "ar" } });
}

/** What customers ask about the subscriptions, with the live prices already inside the answers. */
export function listSubscriptionFaqs(options?: ApiRequestOptions): Promise<SubscriptionFaq[]> {
  return apiRequest("GET", subscriptionPaths.faqs, { ...options, query: { lang: "ar" } });
}

/** Read from the browser (success page, "اشتراكي"), so it goes through the app's same-origin API proxy there. */
export function getOnboardingContact(options?: ApiRequestOptions): Promise<OnboardingContact> {
  return apiRequest("GET", subscriptionPaths.onboardingContact, { ...options, sameOrigin: typeof window !== "undefined" });
}

/** Published plans that open a lab. Read from the browser (`/subscriptions?lab=…`), so same-origin there. */
export function listLabUnlockPlans(labSlug: string, options?: ApiRequestOptions): Promise<LabUnlockPlan[]> {
  return apiRequest("GET", subscriptionPaths.labPlans, { ...options, path: { lab_slug: labSlug }, sameOrigin: typeof window !== "undefined" });
}

// ---------------------------------------------------------------- signed-in customer

/** Opens a Stripe subscription checkout; one idempotency key per plan + seats. */
export function createSubscriptionCheckout(
  body: SubscriptionCheckoutRequest,
  idempotencyKey: string,
  options?: AuthenticatedRequestOptions,
): Promise<SubscriptionCheckoutResponse> {
  return customerRequest("POST", subscriptionPaths.checkout, {
    ...withAuthCookies(options),
    headers: { "Idempotency-Key": idempotencyKey },
    body,
  });
}

/** Prices a plan with a coupon for the signed-in customer; an unusable coupon comes back in `coupon_status`. */
export function quoteSubscription(body: SubscriptionQuoteRequest, options?: AuthenticatedRequestOptions): Promise<SubscriptionQuote> {
  return customerRequest("POST", subscriptionPaths.quote, { ...withAuthCookies(options), body });
}

/** Saves a company's details from step 1 of the team checkout (kept for follow-up even if it never pays). */
export function saveTeamLead(body: TeamLeadRequest, options?: AuthenticatedRequestOptions): Promise<TeamLead> {
  return customerRequest("POST", subscriptionPaths.teamLeads, { ...withAuthCookies(options), body });
}

export function listMySubscriptions(options?: AuthenticatedRequestOptions): Promise<MySubscription[]> {
  return customerRequest("GET", subscriptionPaths.mine, withAuthCookies(options));
}

export function getMySubscription(subscriptionId: SubscriptionId, options?: AuthenticatedRequestOptions): Promise<MySubscriptionDetail> {
  return customerRequest("GET", subscriptionPaths.one, { ...withAuthCookies(options), path: { subscription_id: subscriptionId } });
}

export function getConsultationPerks(options?: AuthenticatedRequestOptions): Promise<ConsultationPerks> {
  return customerRequest("GET", subscriptionPaths.perks, withAuthCookies(options));
}

export function getChooseXState(subscriptionId: SubscriptionId, options?: AuthenticatedRequestOptions): Promise<ChooseXState> {
  return customerRequest("GET", subscriptionPaths.selections, {
    ...withAuthCookies(options),
    path: { subscription_id: subscriptionId },
    query: { lang: "ar" },
  });
}

export function selectChooseXCourse(subscriptionId: SubscriptionId, productId: string): Promise<SuccessResponse<SelectOperation>> {
  return customerRequest("POST", subscriptionPaths.selections, {
    ...withAuthCookies(),
    path: { subscription_id: subscriptionId },
    body: { product_id: productId },
  });
}

export function replaceChooseXCourse(
  subscriptionId: SubscriptionId,
  oldProductId: string,
  newProductId: string,
): Promise<SuccessResponse<ReplaceOperation>> {
  return customerRequest("POST", subscriptionPaths.replace, {
    ...withAuthCookies(),
    path: { subscription_id: subscriptionId },
    body: { old_product_id: oldProductId, new_product_id: newProductId },
  });
}

export function getMyLabs(subscriptionId: SubscriptionId, options?: AuthenticatedRequestOptions): Promise<MyLabsState> {
  return customerRequest("GET", subscriptionPaths.labs, { ...withAuthCookies(options), path: { subscription_id: subscriptionId } });
}

/** Picks a lab from the plan's pool (409 when no picks are left). */
export function selectMyLab(subscriptionId: SubscriptionId, labId: string): Promise<SuccessResponse<SelectLabOperation>> {
  return customerRequest("POST", subscriptionPaths.labs, {
    ...withAuthCookies(),
    path: { subscription_id: subscriptionId },
    body: { lab_id: labId },
  });
}

/** Swaps a pick for another lab (409 once the picked lab has been started). */
export function replaceMyLab(subscriptionId: SubscriptionId, selectionId: string, newLabId: string): Promise<SuccessResponse<ReplaceLabOperation>> {
  return customerRequest("POST", subscriptionPaths.replaceLab, {
    ...withAuthCookies(),
    path: { subscription_id: subscriptionId },
    body: { selection_id: selectionId, new_lab_id: newLabId },
  });
}

/**
 * Stops renewal; access stays until the end of the paid period and the customer can resume.
 * `immediate` ends the subscription now and the plan's access with it.
 */
export function cancelMySubscription(
  subscriptionId: SubscriptionId,
  { immediate = false, idempotencyKey }: { immediate?: boolean; idempotencyKey: string },
): Promise<SuccessResponse<CancelOperation>> {
  return customerRequest("POST", subscriptionPaths.cancel, {
    ...withAuthCookies(),
    path: { subscription_id: subscriptionId },
    headers: { "Idempotency-Key": idempotencyKey },
    body: { immediate },
  });
}

/** Undoes a scheduled cancellation before the period ends; renewal continues. */
export function resumeMySubscription(
  subscriptionId: SubscriptionId,
  idempotencyKey: string,
): Promise<SuccessResponse<ResumeOperation>> {
  return customerRequest("POST", subscriptionPaths.resume, {
    ...withAuthCookies(),
    path: { subscription_id: subscriptionId },
    headers: { "Idempotency-Key": idempotencyKey },
  });
}

/** Opens one payment (card or Tamara) for more years, added after the time already paid for. */
export function renewMySubscription(
  subscriptionId: SubscriptionId,
  body: SubscriptionRenewRequest,
  idempotencyKey: string,
): Promise<SuccessResponse<RenewOperation>> {
  return customerRequest("POST", subscriptionPaths.renew, {
    ...withAuthCookies(),
    path: { subscription_id: subscriptionId },
    headers: { "Idempotency-Key": idempotencyKey },
    body,
  });
}

export const subscriptionKeys = {
  all: ["subscriptions"] as const,
  mine: () => [...subscriptionKeys.all, "mine"] as const,
  one: (id: string) => [...subscriptionKeys.all, "one", id] as const,
  perks: () => [...subscriptionKeys.all, "perks"] as const,
  selections: (id: string) => [...subscriptionKeys.all, "selections", id] as const,
  labs: (id: string) => [...subscriptionKeys.all, "labs", id] as const,
  labPlans: (labSlug: string) => [...subscriptionKeys.all, "lab-plans", labSlug] as const,
  onboardingContact: () => [...subscriptionKeys.all, "onboarding-contact"] as const,
};

export const subscriptionQueries = {
  mine: () => queryOptions({ queryKey: subscriptionKeys.mine(), queryFn: () => listMySubscriptions() }),
  one: (id: string) => queryOptions({ queryKey: subscriptionKeys.one(id), queryFn: () => getMySubscription(id) }),
  perks: () => queryOptions({ queryKey: subscriptionKeys.perks(), queryFn: () => getConsultationPerks(), staleTime: 30_000 }),
  selections: (id: string) => queryOptions({ queryKey: subscriptionKeys.selections(id), queryFn: () => getChooseXState(id) }),
  labs: (id: string) => queryOptions({ queryKey: subscriptionKeys.labs(id), queryFn: () => getMyLabs(id) }),
  labPlans: (labSlug: string) =>
    queryOptions({ queryKey: subscriptionKeys.labPlans(labSlug), queryFn: () => listLabUnlockPlans(labSlug), staleTime: 5 * 60_000, retry: false }),
  onboardingContact: () =>
    queryOptions({ queryKey: subscriptionKeys.onboardingContact(), queryFn: () => getOnboardingContact(), staleTime: 5 * 60_000 }),
};
