import { NextResponse, type NextRequest } from "next/server";

import { getApiBaseUrl } from "@/config/env";
import { ACCESS_COOKIE, EXPERT_ACCESS_COOKIE, SESSION_COOKIE } from "@/lib/auth/cookie-names";
import { backendHeaders } from "@/lib/auth/server/forward";
import { rejectCrossOrigin } from "@/lib/auth/server/guard";
import { authError } from "@/lib/auth/server/respond";

const NO_STORE = { "Cache-Control": "private, no-store" };
const BACKEND_TIMEOUT_MS = 20_000;
const MAX_BODY_BYTES = 64 * 1024;

/**
 * `personal`: guests are welcome, but a customer gets a different answer. When the access token has expired
 * and the session can still be renewed, the call answers 401 (the page renews and asks again) instead of
 * quietly going on as a guest: that showed subscribers their own labs locked.
 */
type Rule = { methods: readonly string[]; pattern: RegExp; session: boolean; personal?: boolean; timeoutMs?: number };

/**
 * `me/*` calls made from the browser (src/lib/api/*, features/*): methods, then the path with `{id}`
 * for one path segment. A new `me/` call from the browser needs its line here. Calls made on the
 * server (avatar upload, LMS launch, the streams) have their own handlers and are not listed.
 */
const ME_ROUTES: ReadonlyArray<readonly [string, string]> = [
  ["GET PATCH", "me"],
  ["GET", "me/access-extensions"],
  ["POST", "me/activity/heartbeat"],
  ["GET", "me/affiliate/balance"],
  ["GET", "me/affiliate/commissions"],
  ["GET", "me/affiliate/coupons"],
  ["GET", "me/affiliate/customers"],
  ["GET", "me/affiliate/overview"],
  ["GET", "me/affiliate/payouts"],
  ["GET", "me/affiliate/payouts/account"],
  ["POST", "me/affiliate/payouts/connect"],
  ["POST", "me/affiliate/payouts/connect/dashboard"],
  ["POST", "me/affiliate/payouts/connect/refresh"],
  ["GET PUT", "me/affiliate/profile"],
  ["GET", "me/affiliate/sales"],
  ["GET", "me/ai/activity"],
  ["GET", "me/ai/balance"],
  ["GET", "me/ai/packs"],
  ["POST", "me/ai/packs/{id}/checkout"],
  ["PUT", "me/certificate-name"],
  ["GET", "me/certificates"],
  ["POST", "me/certificates/claim"],
  ["GET", "me/certificates/{id}"],
  ["GET", "me/entitlements"],
  ["GET", "me/entitlements/{id}/extension-options"],
  ["GET", "me/insights"],
  ["GET", "me/insights/summary"],
  ["POST", "me/insights/summary/refresh"],
  ["GET PUT", "me/learning-goal-profile"],
  ["GET", "me/learning-paths"],
  ["GET", "me/learning-paths/conversation"],
  ["DELETE GET", "me/learning-paths/memory"],
  ["DELETE", "me/learning-paths/memory/{id}"],
  ["DELETE GET", "me/learning-paths/{id}"],
  ["POST", "me/learning-paths/{id}/accept"],
  ["POST", "me/learning-paths/{id}/archive"],
  ["POST", "me/learning-paths/{id}/cart"],
  ["POST", "me/learning-paths/{id}/draft"],
  ["POST", "me/learning-paths/{id}/edits"],
  ["POST", "me/learning-paths/{id}/pause"],
  ["POST", "me/learning-paths/{id}/plan-courses"],
  ["POST", "me/learning-paths/{id}/publish"],
  ["POST", "me/learning-paths/{id}/resume"],
  ["DELETE GET PUT", "me/learning-paths/{id}/schedule"],
  ["POST", "me/learning-paths/{id}/schedule/preview"],
  ["GET", "me/live-seats"],
  ["PUT", "me/live-seats/{id}/whatsapp"],
  ["GET PUT", "me/whatsapp"],
  ["GET", "me/learning-paths/{id}/suggestions"],
  ["GET", "me/lms/courses"],
  ["GET", "me/lms/enrollments"],
  ["GET", "me/lms/quiz-attempts"],
  ["GET", "me/lms/quiz-attempts/{id}"],
  ["GET", "me/lms/quizzes"],
  ["GET", "me/lms/summary"],
  ["DELETE GET POST", "me/memory"],
  ["GET", "me/memory/profile"],
  ["PUT", "me/memory/settings"],
  ["DELETE PATCH", "me/memory/{id}"],
  ["POST", "me/memory/{id}/confirm"],
  ["GET POST", "me/onboarding/answers"],
  ["GET", "me/onboarding/questions"],
  ["GET", "me/planner/calendar"],
  ["GET", "me/planner/goals"],
  ["POST", "me/planner/items"],
  ["DELETE PATCH", "me/planner/items/{id}"],
  ["GET POST", "me/planner/plans"],
  ["DELETE GET PATCH", "me/planner/plans/{id}"],
  ["GET PUT", "me/planner/settings"],
  ["GET", "me/products"],
  ["GET", "me/products/{id}"],
  ["GET", "me/recommendation-context"],
  ["GET", "me/referrals"],
  ["GET", "me/referrals/invites"],
  ["POST", "me/referrals/join"],
  ["GET PUT", "me/skills"],
  ["GET", "me/gifts"],
  ["PATCH", "me/gifts/{id}/recipient"],
  ["POST", "me/gifts/{id}/resend"],
  ["GET", "me/study"],
  ["GET POST", "me/study/artifacts"],
  ["DELETE GET", "me/study/artifacts/{id}"],
  ["POST", "me/study/artifacts/{id}/attempts"],
  ["POST", "me/study/artifacts/{id}/cancel"],
  ["POST", "me/study/artifacts/{id}/cards/{id}/review"],
  ["POST", "me/study/artifacts/{id}/pdf"],
  ["POST", "me/study/artifacts/{id}/versions"],
  ["GET", "me/study/attempts/{id}"],
  ["PUT", "me/study/attempts/{id}/answers/{id}"],
  ["POST", "me/study/attempts/{id}/submit"],
  ["GET", "me/study/cards/due"],
  ["GET", "me/study/conversations"],
  ["DELETE GET PATCH", "me/study/conversations/{id}"],
  ["GET", "me/study/courses/{id}/outline"],
  ["GET POST", "me/study/files"],
  ["DELETE", "me/study/files/{id}"],
  ["POST", "me/study/files/{id}/complete"],
  ["GET", "me/study/files/{id}/download"],
  ["PUT", "me/study/lessons/{id}/mark"],
  ["DELETE GET PUT", "me/study/memory"],
  ["POST", "me/study/memory/notes"],
  ["DELETE", "me/study/memory/notes/{id}"],
  ["POST", "me/study/plans"],
  ["POST", "me/study/plans/preview"],
  ["POST", "me/study/turns"],
  ["POST", "me/study/turns/{id}/cancel"],
  ["GET", "me/study/weak-topics"],
  ["POST", "me/study/weak-topics/dismiss"],
  ["GET", "me/vouchers"],
  ["GET POST", "me/wishlist"],
  ["DELETE", "me/wishlist/{id}"],
];

/**
 * The backend calls a page may make through this app, and nothing else. `session`: the call is
 * about the signed-in customer, so it is refused outright without an access token.
 */
const RULES: readonly Rule[] = [
  // Practice labs allow guests (anonymous id header), so `/me/labs/*` is not session-gated here;
  // the API itself still refuses claim/reset without a signed-in customer.
  { methods: ["GET", "POST", "DELETE"], pattern: /^me\/labs(\/[A-Za-z0-9_-]+)*$/, session: false, personal: true },
  // The signed-in customer's own data: only the `me/*` calls the pages make, each with its methods (SEC-71).
  ...ME_ROUTES.map(([methods, template]) => ({
    methods: methods.split(" "),
    pattern: new RegExp(`^${template.replace(/\{id\}/g, "[A-Za-z0-9_-]+")}$`),
    session: true,
  })),
  // Read by wishlist sync to turn a legacy id into a catalog product id.
  { methods: ["GET"], pattern: /^catalog\/products\/[A-Za-z0-9_-]+$/, session: false },
  // Practice labs: the public catalogue, one runtime definition and its recommendations; a guest
  // may start a session (anonymous progress), while `/me/labs/*` is covered by the session rule.
  { methods: ["GET"], pattern: /^labs$/, session: false, personal: true },
  { methods: ["GET"], pattern: /^labs\/[A-Za-z0-9_-]+(\/recommendations)?$/, session: false, personal: true },
  { methods: ["POST"], pattern: /^labs\/[A-Za-z0-9_-]+\/sessions$/, session: false, personal: true },
  // Onboarding choices (skills, topics, product types), read by the client onboarding steps.
  { methods: ["GET"], pattern: /^catalog\/onboarding-options$/, session: false },
  // Company and trainer requests: country list, phone codes, and cities.
  { methods: ["GET"], pattern: /^requests\/countries$/, session: false },
  { methods: ["GET"], pattern: /^requests\/phone-codes$/, session: false },
  { methods: ["GET"], pattern: /^requests\/countries\/phone-codes$/, session: false },
  { methods: ["GET"], pattern: /^requests\/countries\/[A-Z]{2}\/cities$/, session: false },
  { methods: ["PUT"], pattern: /^requests\/company-training\/draft$/, session: false },
  { methods: ["POST"], pattern: /^requests\/trainer-attachments\/presign$/, session: false },
  { methods: ["POST"], pattern: /^requests\/trainer-attachments\/[A-Za-z0-9-]+\/confirm$/, session: false },
  // Live-diploma catalog reads (list, detail, cohorts, one cohort): public discovery.
  { methods: ["GET"], pattern: /^catalog\/live-diplomas(\/[A-Za-z0-9-]+(\/cohorts(\/[A-Za-z0-9-]+)?)?)?$/, session: false },
  // Live-diploma waitlist: join, read and leave the signed-in customer's entry.
  { methods: ["POST"], pattern: /^catalog\/live-diplomas\/[A-Za-z0-9-]+\/waitlist$/, session: true },
  { methods: ["GET", "DELETE"], pattern: /^catalog\/live-diplomas\/[A-Za-z0-9-]+\/waitlist\/me$/, session: true },
  // Search-page typeahead: public suggestions and matching programs. Exact path only; the
  // endpoint has its own rate-limit bucket and shared Redis cache.
  { methods: ["GET"], pattern: /^search\/autocomplete$/, session: false },
  // Behavior events from the browser; open to guests too (identified by X-Client-Fingerprint).
  { methods: ["POST"], pattern: /^analytics\/events(\/batch)?$/, session: false },
  // The public blog newsletter: subscribe, and one-click unsubscribe from an email link.
  { methods: ["POST"], pattern: /^blog\/(subscribe|unsubscribe)$/, session: false },
  // One-click opt-out from learning-planner reminder emails (token in the link, no session).
  { methods: ["POST"], pattern: /^planner\/unsubscribe$/, session: false },
  // The e-mail settings page behind every learning / marketing e-mail (signed token in the link, no session).
  { methods: ["POST"], pattern: /^emails\/preferences(\/read)?$/, session: false },
  // The signed-in customer's cart, checkout and purchases.
  { methods: ["GET"], pattern: /^cart$/, session: true },
  { methods: ["POST"], pattern: /^cart\/items$/, session: true },
  { methods: ["PATCH", "DELETE"], pattern: /^cart\/items\/[A-Za-z0-9-]+$/, session: true },
  // Certificate add-ons on a cart line (CPD mark, printed copy).
  { methods: ["PUT"], pattern: /^cart\/items\/[A-Za-z0-9-]+\/addons$/, session: true },
  // Public: certificate verification by ID No (PDF downloads go through /api/certificates/[id]/pdf).
  { methods: ["GET"], pattern: /^certificates\/verify\/[A-Za-z0-9_-]{1,64}$/, session: false },
  // Buy now: the certificate add-ons (CPD, printed copy) a product offers, with their prices.
  { methods: ["GET"], pattern: /^catalog\/certificate-addons$/, session: false },
  // `product-quote`: the buy-now / live diploma pay dialog prices a coupon before checkout, for guests too (the
  // customer token goes along when signed in). Paying still needs a session.
  { methods: ["POST"], pattern: /^checkout\/product-quote$/, session: false },
  { methods: ["POST"], pattern: /^checkout\/(quote|sessions|free-enrollments)$/, session: true },
  // Gifts: the link shows what is inside before signing in; buying and accepting need a session.
  { methods: ["POST"], pattern: /^gifts\/preview$/, session: false, personal: true },
  { methods: ["POST"], pattern: /^gifts\/(checkout|accept)$/, session: true },
  // Buying more access time for an entitlement (options are read under `me/`).
  { methods: ["POST"], pattern: /^access-extensions\/checkout(\/bulk|\/lms)?$/, session: true },
  { methods: ["GET"], pattern: /^payments\/intents\/[A-Za-z0-9-]+$/, session: true },
  { methods: ["POST"], pattern: /^payments\/intents\/[A-Za-z0-9-]+\/reconcile$/, session: true },
  // Tamara eligibility, instalment plans and widget key for the cart total: public.
  { methods: ["GET"], pattern: /^payments\/tamara\/options$/, session: false },
  // Affiliates program terms (public) and marketer applications.
  { methods: ["GET"], pattern: /^affiliates\/program$/, session: false },
  { methods: ["POST"], pattern: /^affiliates\/applications$/, session: false },
  { methods: ["GET"], pattern: /^affiliates\/referrals\/resolve$/, session: false },
  { methods: ["GET"], pattern: /^orders(\/[A-Za-z0-9-]+(\/(invoices|transactions))?)?$/, session: true },
  { methods: ["PUT"], pattern: /^orders\/[A-Za-z0-9-]+\/checkout-answer$/, session: true },
  // Customer refund previews, requests and case history on paid order items.
  { methods: ["GET"], pattern: /^refund-cases\/me$/, session: true },
  { methods: ["GET"], pattern: /^refund-cases\/orders\/[A-Za-z0-9-]+\/items\/[A-Za-z0-9-]+\/preview$/, session: true },
  { methods: ["POST"], pattern: /^refund-cases\/orders\/[A-Za-z0-9-]+\/requests$/, session: true },
  // In-app notifications (the dashboard bell): list, unread count, mark read.
  { methods: ["GET"], pattern: /^me\/notifications(\/unread-count)?$/, session: true },
  { methods: ["POST"], pattern: /^me\/notifications\/([A-Za-z0-9-]+\/read|read-all)$/, session: true },
  // Subscriptions: public plans and feature catalog, then the customer's checkout and plan.
  { methods: ["GET"], pattern: /^subscriptions\/(plans(\/[A-Za-z0-9_-]+)?|features)$/, session: false },
  // Who onboards a company after it pays (company plans don't pick courses on the site).
  { methods: ["GET"], pattern: /^subscriptions\/onboarding-contact$/, session: false },
  { methods: ["POST"], pattern: /^subscriptions\/checkout$/, session: true },
  // The plan page prices a coupon before checkout; without this door the coupon never reaches Stripe.
  // Guests see it priced too (the customer token goes along when signed in); paying still needs a session.
  { methods: ["POST"], pattern: /^subscriptions\/quote$/, session: false, personal: true },
  // Which automatic coupons this customer can still use (the list itself is read on the server).
  { methods: ["GET"], pattern: /^promotions\/auto-apply\/me$/, session: true },
  { methods: ["POST"], pattern: /^subscriptions\/team-leads$/, session: true },
  { methods: ["GET"], pattern: /^subscriptions\/me(\/[A-Za-z0-9-]+(\/selections)?)?$/, session: true },
  { methods: ["POST"], pattern: /^subscriptions\/me\/[A-Za-z0-9-]+\/(cancel|resume|renew|selections|selections\/replace)$/, session: true },
  // Direct installments: guests see the plans priced; paying, following them and another card need a session.
  { methods: ["POST"], pattern: /^installments\/quote$/, session: false, personal: true },
  { methods: ["POST"], pattern: /^installments\/checkout$/, session: true },
  { methods: ["GET"], pattern: /^installments\/me(\/[A-Za-z0-9-]+)?$/, session: true },
  { methods: ["POST"], pattern: /^installments\/me\/[A-Za-z0-9-]+\/card$/, session: true },
  // Labs a plan opens: the subscriber's picks (Plus picks 9), and which plans unlock a locked lab.
  { methods: ["GET", "POST"], pattern: /^subscriptions\/me\/[A-Za-z0-9-]+\/labs$/, session: true },
  { methods: ["POST"], pattern: /^subscriptions\/me\/[A-Za-z0-9-]+\/labs\/replace$/, session: true },
  { methods: ["GET"], pattern: /^subscriptions\/labs\/[A-Za-z0-9_-]+\/plans$/, session: false },
  // AI advisor's suggested questions (public). The answer stream has its own handler: this door buffers.
  { methods: ["GET"], pattern: /^advisor\/(suggestions|capabilities)$/, session: false },
  // Recommendations for the signed-in customer (dashboard, after onboarding).
  { methods: ["GET"], pattern: /^recommendations\/me$/, session: true },
  // After onboarding the page waits for an agent to write the reasons (6 to 20 s, at most about 45).
  { methods: ["GET"], pattern: /^recommendations\/me\/advice$/, session: true, timeoutMs: 60_000 },
  // Consultations: public free slots, then booking, the meeting room and its recording.
  { methods: ["GET"], pattern: /^consultations\/products\/[A-Za-z0-9_-]+\/availability$/, session: false },
  { methods: ["POST"], pattern: /^consultations\/bookings$/, session: true },
  { methods: ["GET"], pattern: /^consultations\/bookings\/[A-Za-z0-9-]+(\/recording)?$/, session: true },
  // Whiteboard files of a session (uploads go through /api/consultations/[bookingId]/assets).
  { methods: ["GET"], pattern: /^consultations\/bookings\/[A-Za-z0-9-]+\/assets(\/[A-Za-z0-9-]+)?$/, session: true },
  { methods: ["POST"], pattern: /^consultations\/bookings\/[A-Za-z0-9-]+\/join$/, session: true },
  { methods: ["POST"], pattern: /^consultations\/bookings\/[A-Za-z0-9-]+\/cancel$/, session: true },
  // The expert's own area (403 for customers who are not linked to a consultant); `capability` is
  // the quiet 200 answer the student nav uses instead of probing the 403 route.
  { methods: ["GET"], pattern: /^experts\/me(\/(slots|bookings|summary|services|capability))?$/, session: true },
  { methods: ["PATCH"], pattern: /^experts\/me$/, session: true },
  { methods: ["POST"], pattern: /^experts\/me\/services$/, session: true },
  { methods: ["PATCH", "DELETE"], pattern: /^experts\/me\/services\/[A-Za-z0-9-]+$/, session: true },
  { methods: ["GET"], pattern: /^experts\/me\/bookings\/[A-Za-z0-9-]+$/, session: true },
  { methods: ["POST"], pattern: /^experts\/me\/slots$/, session: true },
  { methods: ["PATCH", "DELETE"], pattern: /^experts\/me\/slots\/[A-Za-z0-9-]+$/, session: true },
  { methods: ["POST"], pattern: /^experts\/me\/bookings\/[A-Za-z0-9-]+\/(approve|reject|cancel)$/, session: true },
  // The expert's drafts: every edit is a draft a Mastery admin approves (profile, page, blog …).
  { methods: ["GET", "POST"], pattern: /^experts\/me\/changes$/, session: true },
  // Expert workspace reads (products, own posts, blog categories). Uploads go through /api/expert/uploads.
  { methods: ["GET"], pattern: /^experts\/me\/(products|posts|blog-categories|agent\/status|consultation-pages|current-page|coupons)$/, session: true },
  // An expert stops one of their approved coupons at once (asking for one is a `coupon` change request).
  { methods: ["POST"], pattern: /^experts\/me\/coupons\/[0-9a-fA-F-]{36}\/stop$/, session: true },
  // The writing assistant's saved conversations and what it remembers about the expert.
  { methods: ["GET"], pattern: /^experts\/me\/agent\/conversations$/, session: true },
  { methods: ["GET", "DELETE"], pattern: /^experts\/me\/agent\/conversations\/[0-9a-fA-F-]{36}$/, session: true },
  { methods: ["GET", "POST", "DELETE"], pattern: /^experts\/me\/agent\/memory$/, session: true },
  { methods: ["PUT"], pattern: /^experts\/me\/agent\/memory\/settings$/, session: true },
  { methods: ["PATCH", "DELETE"], pattern: /^experts\/me\/agent\/memory\/[0-9a-fA-F-]{36}$/, session: true },
  { methods: ["POST"], pattern: /^experts\/me\/agent\/memory\/[0-9a-fA-F-]{36}\/confirm$/, session: true },
  { methods: ["GET"], pattern: /^experts\/me\/share\/(stats|image)$/, session: true },
  // Landings through an expert's share link (anyone; the customer token goes along when signed in), and the
  // visits this browser kept, linked once the visitor signs in.
  { methods: ["POST"], pattern: /^share\/visits$/, session: false },
  { methods: ["POST"], pattern: /^share\/visits\/link$/, session: true },
  { methods: ["GET"], pattern: /^experts\/me\/consultation-pages\/[0-9a-fA-F-]{36}\/readme$/, session: true },
  { methods: ["GET"], pattern: /^experts\/me\/products\/[0-9a-fA-F-]{36}\/stats$/, session: true },
  { methods: ["GET"], pattern: /^experts\/me\/changes\/live\/(profile|page_document|blog_post|consultation_service|coupon|product_page)$/, session: true },
  { methods: ["GET", "PUT"], pattern: /^experts\/me\/changes\/[A-Za-z0-9-]+$/, session: true },
  { methods: ["POST"], pattern: /^experts\/me\/changes\/[A-Za-z0-9-]+\/(submit|cancel)$/, session: true },
  // Support ticket management: categories, related options, tickets, messages, reopen, feedback, download
  { methods: ["GET"], pattern: /^support\/categories$/, session: false },
  // A guest ticket from the public support widget; no session needed.
  { methods: ["POST"], pattern: /^support\/public\/tickets$/, session: false },
  { methods: ["GET"], pattern: /^support\/related-options$/, session: true },
  { methods: ["GET", "POST"], pattern: /^support\/tickets$/, session: true },
  { methods: ["GET"], pattern: /^support\/tickets\/[A-Za-z0-9-]+(\/messages)?$/, session: true },
  { methods: ["POST"], pattern: /^support\/tickets\/[A-Za-z0-9-]+\/(messages|reopen|feedback)$/, session: true },
  { methods: ["GET"], pattern: /^support\/attachments\/[A-Za-z0-9-]+\/download$/, session: true },
];

/**
 * Never through this door: the LMS hand-off answers with the legacy refresh token, which only
 * `/api/lms/launch` may see (it turns it into an httpOnly cookie). The read routes under
 * `me/lms/summary|courses|quizzes` are token-free and stay allowed by the generic `me` rule.
 */
const BLOCKED: readonly RegExp[] = [/^me\/lms\/launch$/];

/** Same charset the backend accepts; anything else is dropped rather than forwarded. */
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{1,200}$/;

type Context = RouteContext<"/api/b2c/[...path]">;

/**
 * Same-origin door to the backend for the browser. The backend lives on another origin that the
 * session cookies are never sent to; here the access token is read from its httpOnly cookie and
 * passed on as a bearer token. An expired token comes back as the backend's 401: the page then
 * refreshes the session (`/api/auth/refresh`) and asks again.
 */
async function forward(request: NextRequest, context: Context): Promise<NextResponse> {
  const path = (await context.params).path.join("/");
  if (BLOCKED.some((pattern) => pattern.test(path))) return authError(404, "invalid_request", "المورد غير موجود.");
  const rule = RULES.find((candidate) => candidate.methods.includes(request.method) && candidate.pattern.test(path));
  if (!rule) return authError(404, "invalid_request", "المورد غير موجود.");

  const mutation = request.method !== "GET";
  if (mutation) {
    const denied = rejectCrossOrigin(request);
    if (denied) return denied;
  }

  // The expert dashboard prefers the expert session (its own sign-in); `capability` answers for
  // customers, so it always goes with the customer token.
  const expertRoute = path.startsWith("experts/me") && path !== "experts/me/capability";
  const accessToken =
    (expertRoute ? request.cookies.get(EXPERT_ACCESS_COOKIE)?.value : undefined) ??
    request.cookies.get(ACCESS_COOKIE)?.value;
  if (!accessToken && (rule.session || (rule.personal && request.cookies.has(SESSION_COOKIE)))) {
    return authError(401, "unauthenticated", "سجّل الدخول للمتابعة.");
  }

  const headers = backendHeaders(request, accessToken);
  const idempotencyKey = request.headers.get("idempotency-key");
  if (mutation && idempotencyKey && IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
    headers.set("Idempotency-Key", idempotencyKey);
  }
  let body: string | undefined;
  if (mutation && request.method !== "DELETE") {
    body = await request.text();
    if (body.length > MAX_BODY_BYTES) return authError(400, "invalid_request", "بيانات الطلب غير صحيحة.");
    if (body) headers.set("Content-Type", "application/json");
    else body = undefined;
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${getApiBaseUrl()}/${path}${request.nextUrl.search}`, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(rule.timeoutMs ?? BACKEND_TIMEOUT_MS),
    });
  } catch (error) {
    console.error("[b2c] backend request failed", request.method, path, error);
    return authError(502, "unavailable", "تعذّر إتمام الطلب حالياً. حاول مجدداً بعد قليل.");
  }

  // Only what the page needs from the backend's response: status, JSON body, and the wait on a 429.
  const responseHeaders = new Headers(NO_STORE);
  const retryAfter = upstream.headers.get("Retry-After");
  if (retryAfter) responseHeaders.set("Retry-After", retryAfter);
  if (upstream.status === 204 || upstream.status === 304) {
    return new NextResponse(null, { status: upstream.status, headers: responseHeaders });
  }
  const contentType = upstream.headers.get("Content-Type") ?? "application/json";
  responseHeaders.set("Content-Type", contentType);
  // Share images come back as PNG: pass the bytes through untouched.
  if (upstream.ok && contentType.startsWith("image/png")) {
    const disposition = upstream.headers.get("Content-Disposition");
    if (disposition) responseHeaders.set("Content-Disposition", disposition);
    return new NextResponse(await upstream.arrayBuffer(), { status: upstream.status, headers: responseHeaders });
  }
  return new NextResponse(await upstream.text(), { status: upstream.status, headers: responseHeaders });
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE };
