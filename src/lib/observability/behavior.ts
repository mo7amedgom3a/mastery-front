import { sendAdEvent, type AdItem } from "@/lib/ad-pixels/events";
import { inDollars } from "@/lib/ad-pixels/money";
import { queueBehaviorEvent } from "@/lib/api/analytics";
import { captureEvent } from "@/lib/observability/posthog";
import { matchRoute, productFromUrl, type ProductKind } from "@/lib/observability/route-pattern";
import type { ShopItem } from "@/lib/shop/store";

/**
 * Product and route behavior tracking. Every event fans out to two sinks:
 *
 * - PostHog (`captureEvent`) — product analytics for the business: funnels, conversion, replay and
 *   heatmaps. Events use the business taxonomy below (`course_viewed`, `checkout_started`, …).
 * - The backend (`queueBehaviorEvent`: batched, via the same-origin `/api/b2c` door) — the analytics and
 *   recommendation history the platform owns. It keeps its own `event_type` names.
 *
 * Cart adds, sign-ups and checkouts also go to the ad platforms' pixels (`sendAdEvent`), which is how
 * campaigns see their results. The purchase is reported by the confirmation page, with its value.
 *
 * Faro deliberately receives none of these: it is the engineering stream (errors, vitals, traces).
 *
 * Calls are fire-and-forget: a tracking failure must never affect what the visitor is doing, and a
 * no-op when PostHog is not configured or the backend is unreachable.
 */

/**
 * PostHog event names. `lesson_*` and some `subscription_*` have no flow in the app yet; they
 * are named here so the features that add them use the agreed taxonomy.
 */
export type ProductEvent =
  | `${ProductKind}_viewed`
  | "product_clicked"
  | "course_searched"
  | "wishlist_added"
  | "wishlist_removed"
  | "cart_added"
  | "cart_removed"
  | "coupon_applied"
  | "coupon_rejected"
  | "payment_method_selected"
  | "checkout_started"
  | "checkout_redirect_stalled"
  | "payment_completed"
  | "payment_failed"
  | "payment_cancelled"
  | "order_viewed"
  | "login_started"
  | "signed_up"
  | "signed_in"
  | "signed_out"
  | "auth_gate_opened"
  | "subscription_offer_viewed"
  | "subscription_offer_clicked"
  | "subscription_started"
  | "subscription_cancelled"
  | "lesson_started"
  | "lesson_completed"
  | "advisor_mode_switched"
  | "advisor_contact_clicked"
  | "ai_advisor_opened"
  | "ai_recommendation_clicked"
  | AiEvent
  | "autocomplete_selected"
  | "autocomplete_impression"
  | "search_correction_selected";

/** Titles are capped so a stray long string cannot bloat an event. */
const TITLE_LIMIT = 120;

function clip(value?: string | null): string | undefined {
  if (!value) return undefined;
  return value.length > TITLE_LIMIT ? value.slice(0, TITLE_LIMIT) : value;
}

/**
 * The route pattern the visitor is on right now. Stamped on every page-scoped event so a click,
 * wishlist add or cart add can be attributed to the page (e.g. `/search`) it happened on, not only
 * page views.
 */
function currentRoute(): string | undefined {
  if (typeof window === "undefined") return undefined;
  return matchRoute(window.location.pathname).pattern;
}

type BackendEvent = {
  entityType: string;
  legacyId?: number | null;
  productId?: string | null;
  metadata?: Record<string, unknown>;
};

/** PostHog gets `event`; the backend keeps its historical `eventType`. */
function send(
  event: ProductEvent,
  eventType: string,
  attributes: Record<string, unknown>,
  backend: BackendEvent,
): void {
  captureEvent(event, attributes);
  // Queued and sent in batches (with the page, session and device), flushed when the tab hides.
  queueBehaviorEvent({
    event_type: eventType,
    entity_type: backend.entityType,
    legacy_entity_id: backend.legacyId ?? null,
    product_id: backend.productId ?? null,
    metadata: backend.metadata,
  });
}

/**
 * A route (initial load or client navigation). Only product detail pages emit an event —
 * `course_viewed`, `diploma_viewed`, … — page views themselves are PostHog's own `$pageview`.
 */
export function trackProductView(url: string): void {
  const match = matchRoute(url);
  if (!match.product) return;
  send(
    `${match.product.kind}_viewed`,
    "product_view",
    { route: match.pattern, product_kind: match.product.kind, legacy_entity_id: match.product.id },
    {
      entityType: "product",
      legacyId: match.product.id,
      metadata: { route: match.pattern, kind: match.product.kind },
    },
  );
}

export type ClickContext = { surface?: string; position?: number };

export function trackProductClick(
  product: { kind: ProductKind; id: number; title?: string | null },
  context?: ClickContext,
): void {
  const route = currentRoute();
  const attributes: Record<string, unknown> = {
    route,
    product_kind: product.kind,
    legacy_entity_id: product.id,
    title: clip(product.title),
    surface: context?.surface,
    position: context?.position,
  };
  send("product_clicked", "product_click", attributes, {
    entityType: "product",
    legacyId: product.id,
    metadata: { route: route ?? null, kind: product.kind, title: clip(product.title) ?? null, surface: context?.surface ?? null, position: context?.position ?? null },
  });
}

/** Click handler helper for a card: resolves the product from the detail-page href, if it is one. */
export function trackProductClickFromHref(
  href: string,
  title: string | null | undefined,
  context?: ClickContext,
): void {
  const product = productFromUrl(href);
  if (!product) return;
  trackProductClick({ kind: product.kind, id: product.id, title }, context);
}

function productMetadata(item: ShopItem): Record<string, unknown> {
  return {
    route: currentRoute() ?? null,
    kind: item.kind,
    title: clip(item.title) ?? null,
    price_amount: item.priceAmount ?? null,
  };
}

function productAttributes(item: ShopItem, action: "add" | "remove"): Record<string, unknown> {
  return {
    route: currentRoute(),
    product_kind: item.kind,
    legacy_entity_id: item.id,
    title: clip(item.title),
    price_amount: item.priceAmount ?? undefined,
    action,
  };
}

const adItem = (item: ShopItem): AdItem => ({ id: item.slug ?? `${item.kind}-${item.id}`, quantity: 1 });

/** Catalog prices are in US dollars. */
function trackAdCartAdd(items: readonly ShopItem[]): void {
  const total = items.reduce((sum, item) => sum + (item.priceAmount ?? 0), 0);
  sendAdEvent({
    name: "add_to_cart",
    items: items.map(adItem),
    ...(total > 0 ? { money: { value: Math.round(total * 100) / 100, currency: "USD" } } : {}),
  });
}

export function trackWishlist(item: ShopItem, added: boolean): void {
  const action = added ? "add" : "remove";
  send(added ? "wishlist_added" : "wishlist_removed", added ? "wishlist_add" : "wishlist_remove", productAttributes(item, action), {
    entityType: "product",
    legacyId: item.id,
    metadata: productMetadata(item),
  });
}

export function trackCart(item: ShopItem, added: boolean): void {
  const action = added ? "add" : "remove";
  if (added) trackAdCartAdd([item]);
  send(added ? "cart_added" : "cart_removed", added ? "cart_add" : "cart_remove", productAttributes(item, action), {
    entityType: "product",
    legacyId: item.id,
    metadata: productMetadata(item),
  });
}

/** The "add everything from the wishlist" action: one event with the count and keys. */
export function trackCartBulk(items: readonly ShopItem[]): void {
  if (items.length === 0) return;
  trackAdCartAdd(items);
  const keys = items.map((item) => item.key);
  const route = currentRoute();
  send(
    "cart_added",
    "cart_add",
    { route, product_kind: "mixed", count: items.length, keys: keys.join(",") },
    { entityType: "product", metadata: { route: route ?? null, count: items.length, keys } },
  );
}

export type SearchSummary = {
  q?: string;
  types: readonly string[];
  categories: readonly string[];
  skills: readonly string[];
  tags: readonly string[];
  trainers: readonly string[];
  priceMin?: number | null;
  priceMax?: number | null;
  sort?: string;
  mode?: string;
  page?: number;
};

export function trackSearch(summary: SearchSummary): void {
  const filterCount = summary.categories.length + summary.skills.length + summary.tags.length + summary.trainers.length;
  const route = currentRoute();
  send(
    "course_searched",
    "search",
    {
      route,
      query: clip(summary.q),
      types: summary.types.join(","),
      sort: summary.sort,
      mode: summary.mode,
      page: summary.page ?? 1,
      filter_count: filterCount,
    },
    {
      entityType: "search",
      metadata: {
        route: route ?? null,
        q: clip(summary.q) ?? null,
        types: summary.types,
        categories: summary.categories,
        skills: summary.skills,
        tags: summary.tags,
        trainers: summary.trainers,
        price_min: summary.priceMin ?? null,
        price_max: summary.priceMax ?? null,
        sort: summary.sort ?? null,
        mode: summary.mode ?? null,
        page: summary.page ?? 1,
      },
    },
  );
}

export type SearchCorrectionSelection = {
  /** What the visitor typed. */
  query: string;
  /** The phrase the notice offered. */
  corrected: string;
  /** Which link was used. */
  action: "did_you_mean" | "search_instead" | "alternative";
  /** Present on the "did you mean" link; useful for precision analysis. */
  confidence?: number;
};

/**
 * A click on the spelling notice. The backend already records that a suggestion was shown in
 * `search.performed`, so acceptance rate = these clicks / searches carrying a suggestion.
 */
export function trackSearchCorrection(selection: SearchCorrectionSelection): void {
  const route = currentRoute();
  const attributes = {
    route,
    query: clip(selection.query),
    corrected: clip(selection.corrected),
    action: selection.action,
    confidence: selection.confidence,
  };
  send("search_correction_selected", "search.correction.selected", attributes, {
    entityType: "search",
    metadata: {
      route: route ?? null,
      q: clip(selection.query) ?? null,
      corrected: clip(selection.corrected) ?? null,
      action: selection.action,
      confidence: selection.confidence ?? null,
    },
  });
}

export type AuthEvent = "login_started" | "registered" | "signed_in" | "signed_out" | "auth_gate_opened";

export function trackAuth(eventType: AuthEvent, metadata?: Record<string, unknown>): void {
  const route = currentRoute();
  const payload = { route, ...metadata };
  if (eventType === "registered") sendAdEvent({ name: "sign_up" });
  send(eventType === "registered" ? "signed_up" : eventType, eventType, payload, { entityType: "auth", metadata: { ...payload, route: route ?? null } });
}

export type AutocompleteImpression = {
  query: string;
  suggestionCount: number;
  resultCount: number;
};

/**
 * The dropdown rendered for a query. Sent once per distinct query per mount (see the
 * component): impressions answer "did the suggestions help?" when joined with selections.
 */
export function trackAutocompleteImpression(impression: AutocompleteImpression): void {
  const route = currentRoute();
  const attributes = {
    route,
    query: clip(impression.query),
    suggestion_count: impression.suggestionCount,
    result_count: impression.resultCount,
  };
  send("autocomplete_impression", "autocomplete.impression", attributes, {
    entityType: "search",
    metadata: {
      route: route ?? null,
      q: clip(impression.query) ?? null,
      suggestion_count: impression.suggestionCount,
      result_count: impression.resultCount,
    },
  });
}

export type AutocompleteSelection = AutocompleteImpression & {
  /** The suggestion phrase, or the title of the program that was opened. */
  text: string;
  /** `keyword` / `popular_search` / `spelling` for a suggestion, the product type for a result. */
  type: string;
  kind: "suggestion" | "result";
  /** 0-based position in the dropdown, for click-through-rate by rank. */
  position: number;
};

export function trackAutocompleteSelection(selection: AutocompleteSelection): void {
  const route = currentRoute();
  const attributes = {
    route,
    query: clip(selection.query),
    selected: clip(selection.text),
    selected_type: selection.type,
    kind: selection.kind,
    position: selection.position,
    suggestion_count: selection.suggestionCount,
    result_count: selection.resultCount,
  };
  send("autocomplete_selected", "autocomplete.select", attributes, {
    entityType: "search",
    metadata: {
      route: route ?? null,
      q: clip(selection.query) ?? null,
      selected: clip(selection.text) ?? null,
      selected_type: selection.type,
      kind: selection.kind,
      position: selection.position,
      suggestion_count: selection.suggestionCount,
      result_count: selection.resultCount,
    },
  });
}

export type CheckoutEvent = "order_created" | "redirect_stalled" | "payment_settled" | "order_viewed";

export function trackCheckout(
  eventType: CheckoutEvent,
  attributes: Record<string, string | number | boolean | undefined>,
  metadata?: Record<string, unknown>,
): void {
  const route = currentRoute();
  const { total, currency } = attributes;
  if (eventType === "order_created" && typeof total === "number" && total > 0 && typeof currency === "string") {
    sendAdEvent({ name: "checkout", items: [], money: inDollars(Math.round(total * 100), currency) });
  }
  send(checkoutEvent(eventType, attributes), eventType, { route, ...attributes }, {
    entityType: "order",
    metadata: metadata ?? { ...attributes, route },
  });
}

/** The API says `succeeded` for a paid order. */
const PAID = new Set<unknown>(["succeeded", "paid"]);

export function checkoutEvent(eventType: CheckoutEvent, attributes: Record<string, unknown>): ProductEvent {
  if (eventType === "order_created") return "checkout_started";
  if (eventType === "redirect_stalled") return "checkout_redirect_stalled";
  if (eventType === "payment_settled") {
    if (PAID.has(attributes.status)) return "payment_completed";
    // An old order opened again after its refund: neither a sale nor a failed payment.
    if (String(attributes.status).endsWith("refunded")) return "order_viewed";
    return attributes.status === "cancelled" ? "payment_cancelled" : "payment_failed";
  }
  return "order_viewed";
}

export type SubscriptionOfferEvent = {
  surface: "product" | "cart" | "learning_path";
  planId: string;
  planSlug: string;
  interval: string;
  planAmount: number;
  /** What the visitor would have paid without the plan. */
  comparedAmount: number;
};

/** The "subscribe instead" card: seen (once per mount) or followed to the plan. */
export function trackSubscriptionOffer(action: "viewed" | "clicked", offer: SubscriptionOfferEvent): void {
  const attributes = {
    route: currentRoute(),
    surface: offer.surface,
    plan_id: offer.planId,
    plan_slug: offer.planSlug,
    interval: offer.interval,
    plan_amount: offer.planAmount,
    compared_amount: offer.comparedAmount,
  };
  send(`subscription_offer_${action}`, `subscription_offer.${action}`, attributes, {
    entityType: "subscription_plan",
    metadata: { ...attributes, route: attributes.route ?? null },
  });
}

/**
 * The quote's verdict on a coupon code (PostHog only: the backend sees the coupon on the order).
 * Fired once per code and verdict, not on every re-quote.
 */
export function trackCoupon(coupon: { code: string; status: string; discountAmount: number }, currency?: string): void {
  captureEvent(coupon.status === "applied" ? "coupon_applied" : "coupon_rejected", {
    route: currentRoute(),
    code: coupon.code.toUpperCase(),
    status: coupon.status,
    discount_amount: coupon.discountAmount,
    currency,
  });
}

/** The visitor picked a payment method (card, mada, apple_pay, tabby, tamara) on the cart page. */
export function trackPaymentMethod(method: string, total?: number, currency?: string): void {
  captureEvent("payment_method_selected", { route: currentRoute(), payment_method: method, total, currency });
}

export type AdvisorEvent = "ai_advisor_opened" | "ai_recommendation_clicked" | "advisor_mode_switched" | "advisor_contact_clicked";

/** The AI advisor widget: opened, or one of its recommended products clicked. */
export function trackAdvisor(eventType: AdvisorEvent, metadata?: Record<string, unknown>): void {
  const route = currentRoute();
  const payload = { route, ...metadata };
  send(eventType, eventType, payload, { entityType: "advisor", metadata: { ...payload, route: route ?? null } });
}

export type AiAgent = "advisor" | "study" | "learning_path";
export type AiEvent = "ai_opened" | "ai_message_sent" | "ai_reply_received" | "ai_item_created" | "ai_points_used_up";

export type AiEventContext = {
  /** Links the chat in the admin to this visit's recording. */
  conversation_id?: string | null;
  surface?: string;
  product_type?: string;
  product_slug?: string;
  /** How the reply ended, or what kind of item was made. */
  status?: string;
  item_type?: string;
  duration_ms?: number;
};

/**
 * A step in a chat with one of the AI agents (PostHog only: the backend stores the chats, tokens and
 * cost itself). The type lists every property on purpose: what the customer or the agent wrote is never sent.
 */
export function trackAi(event: AiEvent, agent: AiAgent, context: AiEventContext = {}): void {
  captureEvent(event, { route: currentRoute(), agent, ...context });
}
