import type { Route } from "next";

/**
 * Single source of truth for internal URLs.
 *
 * Some destinations (auth) are not built yet, and listing URLs carry a query string, so
 * `typedRoutes` cannot verify them. They are cast here, once, instead of at every call site. When
 * a page ships, its entry keeps working unchanged. Render these with `prefetch={false}` until the
 * page exists (see `AppLink`).
 *
 * Every catalog listing is the search page with a filter preset (param order matches
 * `searchHref` in features/search/model/params.ts). `/courses`, `/diplomas`, `/packages` and
 * `/consultations` redirect there (next.config.ts).
 */
const route = (path: string) => path as Route;

/** The id at the start of a detail-page segment; null when the segment doesn't start with one. */
export function parseProductSlug(segment: string): number | null {
  const match = segment.match(/^(\d+)(?:-|$)/);
  const id = match ? Number(match[1]) : NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/**
 * Expert-profile segment: `{key}-{name}`, e.g. `9-د._مظهر_قنطقجي`. The key is what the API looks up:
 * the trainer id, `c{id}` for an expert who only gives consultations, or the instructor uuid of a B2C-only expert.
 */
export function expertSlug(key: string | number, name?: string | null): string {
  const label = name?.trim().replace(/\s+/g, "_");
  return label ? `${key}-${label}` : String(key);
}

/** The expert key at the start of a profile segment; null when the segment doesn't start with one. */
export function parseExpertSlug(segment: string): string | null {
  return segment.match(/^(c?[1-9]\d{0,9}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:-|$)/i)?.[1] ?? null;
}

/** The expert key of a Studio instructor ref (`legacy:trainer:9`, `legacy:consultant:4`, `b2c:<uuid>`). */
export function expertKeyOfRef(ref: string): string | null {
  const legacy = ref.match(/^legacy:(trainer|consultant):(\d+)$/);
  if (legacy) {
    return legacy[1] === "trainer" ? legacy[2] : `c${legacy[2]}`;
  }
  return ref.startsWith("b2c:") ? parseExpertSlug(ref.slice(4)) : null;
}

const expertRoute = (key: string | number, name?: string | null) =>
  route(`/experts/${encodeURIComponent(expertSlug(key, name))}`);

export type LandingSectionId = "offerings" | "expert-videos" | "courses" | "diplomas" | "packages" | "bundles" | "consultations" | "plans" | "business" | "about" | "experts" | "faq";

export const routes = {
  home: "/" as Route,
  /** In-page anchor on the landing page; nav points here until the dedicated listing pages ship. */
  section: (id: LandingSectionId) => route(`/#${id}`),
  login: route("/login"),
  register: route("/register"),
  /** Auth pages with a return path, e.g. back to the card the visitor was on. */
  loginThen: (next: string) => route(`/login?next=${encodeURIComponent(next)}`),
  registerThen: (next: string) => route(`/register?next=${encodeURIComponent(next)}`),
  search: route("/search"),
  /** A free-text search, e.g. programs for a skill the student targets. */
  searchFor: (query: string) => route(`/search?q=${encodeURIComponent(query)}`),
  courses: route("/search?type=course"),
  /**
   * A course page: `/courses/{id}`, the page's canonical URL. Old `/courses/{id}-{link_name}` links still
   * work (the page redirects them), but links point straight at the canonical so no click pays a redirect.
   */
  course: (id: number) => route(`/courses/${id}`),
  /** Courses of one legacy category; search category slugs are `legacy-category-{id}`. */
  category: (id: number | string) =>
    route(`/search?type=course&category=legacy-category-${encodeURIComponent(String(id))}`),
  /** One product type inside a catalog category slug (`legacy-category-27`, `marketing/sales`). */
  categoryOf: (type: "course" | "diploma" | "package" | "consultation", slug: string) =>
    route(`/search?type=${type}&category=${encodeURIComponent(slug)}`),
  /** Every product type inside a catalog category slug; slashes stay readable, as in `searchHref`. */
  searchCategory: (slug: string) =>
    route(`/search?category=${encodeURIComponent(slug).replaceAll("%2F", "/")}`),
  diplomas: route("/search?type=diploma"),
  /** A diploma page: `/diplomas/{id}`, its canonical URL (see `course`). */
  diploma: (id: number) => route(`/diplomas/${id}`),
  /** Every trainer and expert, searchable by name and field (`?q=&field=&kind=`). */
  experts: route("/experts"),
  /** One profile page for a trainer, a consultant, or someone who is both. */
  expert: expertRoute,
  /** A trainer's profile is their expert page: the trainer id is the expert key. */
  instructor: (id: number, name?: string | null) => expertRoute(id, name),
  /** The public blog (مدونة ماستري) and one post. */
  blog: route("/blog"),
  blogPost: (slug: string) => route(`/blog/${encodeURIComponent(slug)}`),
  /** The blog's curated author profiles (cinematic expert pages), and one profile. */
  blogAuthors: route("/blog/authors"),
  blogAuthor: (slug: string) => route(`/blog/authors/${encodeURIComponent(slug)}`),
  /** The unsubscribe link carried by every newsletter email. */
  blogUnsubscribe: (token: string) => route(`/blog/unsubscribe?token=${encodeURIComponent(token)}`),
  live: route("/live"),
  liveTraining: (slug: string) => route(`/live/${encodeURIComponent(slug)}`),
  /** One cohort's own page (its title, price and details), whichever cohort the diploma's page shows. */
  liveCohort: (slug: string, cohort: number) => route(`/live/${encodeURIComponent(slug)}/${cohort}`),
  packages: route("/search?type=package"),
  package: (id: number | string) => route(`/packages/${encodeURIComponent(String(id))}`),
  /** حزم ماستري: catalog bundles (diplomas, courses, consultations…) keyed by their catalog slug. */
  bundle: (slug: string) => route(`/bundles/${encodeURIComponent(slug)}`),
  consultations: route("/search?type=consultation"),
  consultation: (id: number | string) => route(`/consultations/${encodeURIComponent(String(id))}`),
  /** The consultation page with its booking dialog already open ("احجز الآن" on cards). */
  consultationBooking: (id: number | string) => route(`/consultations/${encodeURIComponent(String(id))}?book=1`),
  business: route("/business"),
  /** The full B2B story: every corporate service, the training library, stories and the request flow. */
  businessB2b: route("/business/b2b"),
  /** Sales-team training landing page; noindexed pending final offer and copy approval. */
  businessSales: route("/business/sales"),
  /** The company training request, one page per step (`/business/request/company`, …). */
  businessRequest: (step?: string) => route(step ? `/business/request/${encodeURIComponent(step)}` : "/business/request"),
  businessRequestDone: route("/business/request/done"),
  /** Subscription plans (pricing) and one plan's page, keyed by its catalog slug. */
  subscriptions: route("/subscriptions"),
  /** Individual plans are `/subscriptions` (B2C only); company plans live on the B2B landing's plans section. */
  subscriptionsFor: (audience: "individual" | "company") =>
    route(audience === "company" ? "/business/b2b#plans" : "/subscriptions"),
  subscription: (slug: string) => route(`/subscriptions/${encodeURIComponent(slug)}`),
  /** A plan's page opened from a learning path that recommends it: after paying, checkout returns to that path. */
  subscriptionForPath: (slug: string, pathId: string) =>
    route(`/subscriptions/${encodeURIComponent(slug)}?from_path=${encodeURIComponent(pathId)}`),
  /** A Choose-X plan's page opened for these courses (catalog slugs): they are picked into the subscription after paying. */
  subscriptionPicking: (slug: string, picks: readonly string[]) =>
    route(`/subscriptions/${encodeURIComponent(slug)}?pick=${picks.map(encodeURIComponent).join(",")}`),
  /** The plans that open one lab, highlighted on the pricing page. */
  subscriptionsForLab: (labSlug: string) => route(`/subscriptions?lab=${encodeURIComponent(labSlug)}`),
  /** A company plan's checkout flow: team details, then review with the live price (`/subscriptions/{slug}/team/details`). */
  subscriptionTeam: (slug: string, step: "details" | "review") =>
    route(`/subscriptions/${encodeURIComponent(slug)}/team/${step}`),
  trainers: route("/trainers"),
  marketers: route("/marketers"),
  /** The step-by-step marketer application (`/marketers/apply/<step>`). */
  marketersApply: (step?: string) => route(step ? `/marketers/apply/${encodeURIComponent(step)}` : "/marketers/apply"),
  marketersApplyDone: route("/marketers/apply/done"),
  cart: route("/cart"),
  /** Public certificate verification: the lookup form, and one certificate by its ID No. */
  verify: route("/verify"),
  verifyCertificate: (code: string) => route(`/verify/${encodeURIComponent(code)}`),
  wishlist: route("/wishlist"),
  /** Stripe sends the buyer back here; the backend appends `order_id` and `payment_intent_id`. */
  checkoutSuccess: route("/checkout/success"),
  checkoutCancelled: route("/checkout/cancelled"),
  checkoutFailed: route("/checkout/failed"),
  /** The signed-in student's area (`/students/*`, guests are sent to sign in by `middleware.ts`). */
  studentHome: route("/students"),
  studentOnboarding: (step?: string) => route(step ? `/students/onboarding/${encodeURIComponent(step)}` : "/students/onboarding"),
  studentOnboardingStart: route("/students/onboarding/start"),
  studentLearning: route("/students/learning"),
  /** A bundle or package the student can open: every resource inside it, with its details. */
  studentBundle: (slug: string) => route(`/students/learning/bundle/${encodeURIComponent(slug)}`),
  studentPackage: (id: number) => route(`/students/learning/package/${id}`),
  /** What the platform offers (Mastery AI, the path planner, insights…), and one feature's public page. */
  features: route("/features"),
  feature: (slug: string) => route(`/features/${encodeURIComponent(slug)}`),
  /** Practice labs (scripted simulations). The hub is indexed; one lab's own page is not. */
  labs: route("/labs"),
  lab: (slug: string) => route(`/labs/${encodeURIComponent(slug)}`),
  /** Quiz history (LMS) and detailed learning progress. */
  studentExams: route("/students/exams"),
  studentProgress: route("/students/progress"),
  studentInsights: route("/students/insights"),
  studentProfile: route("/students/profile"),
  /** The AI learning path (planner chat, phases, offer); `?replan=1` opens the re-plan chat. */
  studentLearningPath: (replan?: boolean) => route(replan ? "/students/learning-path?replan=1" : "/students/learning-path"),
  /** Back on the path after subscribing to the plan it recommends: the page adds the path's courses to the subscription. */
  studentLearningPathAfterPlan: (pathId: string) => route(`/students/learning-path?plan_subscribed=${encodeURIComponent(pathId)}`),
  /** One path: its stages as a list or a map, its cost and its actions. */
  studentLearningPathDetail: (pathId: string) => route(`/students/learning-path/${encodeURIComponent(pathId)}`),
  /** The path builder: tick, remove, swap or add steps (a running path is edited as a draft). */
  studentLearningPathEdit: (pathId: string) => route(`/students/learning-path/${encodeURIComponent(pathId)}/edit`),
  /** The guided wizard for a new path: goal, then budget and hours, then review. */
  studentLearningPathNew: route("/students/learning-path/new"),
  /** Paths side by side. */
  studentLearningPathCompare: (pathIds: readonly string[]) =>
    route(`/students/learning-path/compare?ids=${pathIds.map(encodeURIComponent).join(",")}`),
  /** «ماستري الذكي»: the study agent over the student's own lectures, optionally with one course (product id or slug) selected. */
  studentMasteryAi: (course?: string) => route(course ? `/students/mastery-ai?course=${encodeURIComponent(course)}` : "/students/mastery-ai"),
  /** The point packs of «ماستري الذكي», and the balance. */
  studentPoints: route("/students/mastery-ai/points"),
  /** The learning calendar, under «مسار التعلّم»; `date` (YYYY-MM-DD) opens on that day, as reminder emails do. */
  studentPlanner: (date?: string) =>
    route(date ? `/students/learning-path/planner?date=${encodeURIComponent(date)}` : "/students/learning-path/planner"),
  studentTransactions: route("/students/transactions"),
  studentInvoices: route("/students/invoices"),
  studentWishlist: route("/students/wishlist"),
  studentCart: route("/students/cart"),
  studentOrders: route("/students/orders"),
  /** Direct installments the student pays, and one of them. */
  studentInstallments: route("/students/installments"),
  studentInstallment: (contractId: string) => route(`/students/installments/${encodeURIComponent(contractId)}`),
  studentVouchers: route("/students/vouchers"),
  /** «هداياي»: what the customer bought for other people. */
  studentGifts: route("/students/gifts"),
  /** Where a gift's e-mail leads (`?token=`). */
  gift: route("/gift"),
  studentReferrals: route("/students/referrals"),
  studentNotifications: route("/students/notifications"),
  studentOrder: (orderId: string) => route(`/students/orders/${encodeURIComponent(orderId)}`),
  studentAccess: route("/students/access"),
  /** «تعلّمي» on its «المنتهي» tab. */
  studentEndedAccess: route("/students/access?status=expired"),
  /** Certificates the student earned, and one certificate (view, download, share, printed-copy tracking). */
  studentCertificates: route("/students/certificates"),
  studentCertificate: (certificateId: string) => route(`/students/certificates/${encodeURIComponent(certificateId)}`),
  /** The customer's subscription: plan, renewal, included programs and Choose-X picks. */
  studentSubscription: route("/students/subscription"),
  /** Back from subscribing to a Choose-X plan for these courses: the page picks them into the subscription. */
  studentSubscriptionPicking: (picks: readonly string[]) => route(`/students/subscription?pick=${picks.map(encodeURIComponent).join(",")}`),
  /** Booked consultations; Stripe returns here after paying for one. */
  studentConsultations: route("/students/consultations"),
  studentConsultation: (bookingId: string) => route(`/students/consultations/${encodeURIComponent(bookingId)}`),
  /** The live meeting room, full screen (outside the dashboard chrome). */
  consultationSession: (bookingId: string) => route(`/students/session/${encodeURIComponent(bookingId)}`),
  /** Student customer support & ticket management. */
  studentSupport: route("/students/support"),
  studentSupportNew: route("/students/support/new"),
  studentSupportTicket: (ticketId: string) => route(`/students/support/${encodeURIComponent(ticketId)}`),
  /** The expert dashboard (`/expert/*`, guests are sent to sign in by `middleware.ts`). */
  expertDashboard: route("/expert"),
  expertServices: route("/expert/consultations"),
  expertBookings: route("/expert/bookings"),
  expertBooking: (bookingId: string) => route(`/expert/bookings/${encodeURIComponent(bookingId)}`),
  expertCalendar: route("/expert/calendar"),
  expertSettings: route("/expert/settings"),
  /** The expert's drafts and their review status (every edit waits for a Mastery admin). */
  expertChanges: route("/expert/changes"),
  expertProducts: route("/expert/products"),
  expertCoupons: route("/expert/coupons"),
  expertShare: route("/expert/share"),
  expertProfile: route("/expert/profile"),
  expertPage: route("/expert/page"),
  expertBlog: route("/expert/blog"),
  expertBlogNew: route("/expert/blog/new"),
  expertBlogPost: (postId: string) => route(`/expert/blog/${encodeURIComponent(postId)}`),
  /** The expert studio: full-width editors with a live preview (drafts for admin approval). */
  expertStudioProfile: route("/expert/studio/profile"),
  expertStudioPage: route("/expert/studio/profile?mode=page"),
  expertStudioBlogNew: route("/expert/studio/blog/new"),
  expertStudioBlog: (postId: string) => route(`/expert/studio/blog/${encodeURIComponent(postId)}`),
  expertConsultationPages: route("/expert/consultation-pages"),
  expertProductStats: (productId: string) => route(`/expert/products/${encodeURIComponent(productId)}`),
  expertStudioConsultation: (productId: string) => route(`/expert/studio/consultations/${encodeURIComponent(productId)}`),
  /** Expert sign-in (email, then an emailed code); open to guests (`middleware.ts`). */
  expertLogin: route("/expert/login"),
  /** The marketer dashboard (signed in; the public programme page is `marketers`). */
  marketerDashboard: route("/marketer"),
  marketerCustomers: route("/marketer/customers"),
  marketerSales: route("/marketer/sales"),
  marketerCommissions: route("/marketer/commissions"),
  marketerCoupons: route("/marketer/coupons"),
  /** Balance, the Stripe payout account and payout history. */
  marketerPayouts: route("/marketer/payouts"),
  marketerProfile: route("/marketer/profile"),
  privacy: route("/privacy"),
  terms: route("/terms"),
  pointsTerms: route("/terms#points"),
  refundTerms: route("/terms#refund"),
  /** Installment terms and how every way to pay works. */
  installmentTerms: route("/terms/installments"),
} as const;
