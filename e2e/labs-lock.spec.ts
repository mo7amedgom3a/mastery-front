import { expect, test, type Page } from "@playwright/test";

/**
 * Locked labs: the hub badges free and locked labs, a locked lab shows the paywall (plans, subscribe,
 * free lab), and `/subscriptions?lab=…` highlights the plans that open it. The labs API is mocked, so
 * this runs against any dev stack (`npm run dev`, :3000).
 */
const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const found: string[] = [];
  errors.set(page, found);
  page.on("pageerror", (error) => found.push(error.message));
});
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([]);
});

const FREE = "launch-week-showcase";
const LOCKED = "governance-first-board";

const card = (slug: string, title: string) => ({
  slug,
  engine_key: "blocks",
  title,
  tagline: "وصف قصير للمختبر",
  field_category_id: 35,
  category_name: "الحوكمة",
  difficulty: "متوسط",
  minutes: 15,
  color: "purple",
  skills: ["decision", "strategy"],
});

const plan = (planId: string, slug: string, title: string) => ({
  plan_id: planId,
  slug,
  title,
  audience_type: "individual",
  billing_interval: "year",
  price: "199.00",
  currency_code: "USD",
  access_mode: "all",
});

const lockedAccess = (unlockPlans: unknown[] = []) => ({ state: "locked", reason: "subscription_required", unlock_plans: unlockPlans });

async function mockLabs(page: Page) {
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { customer: null, refreshable: false } }));
  await page.route("**/api/b2c/labs", (route) =>
    route.fulfill({
      json: {
        total: 2,
        items: [
          { ...card(FREE, "أسبوع إطلاق المنتج"), lab_id: "l1", version: 1, status: "published", scorer: "server", attempt_count: 0, best_score: null, is_free: true, access: { state: "free", reason: "free", unlock_plans: [] } },
          { ...card(LOCKED, "أول مجلس إدارة"), lab_id: "l2", version: 1, status: "published", scorer: "client", attempt_count: 0, best_score: null, is_free: false, access: lockedAccess() },
        ],
      },
    }),
  );
  await page.route(`**/api/b2c/labs/${LOCKED}*`, (route) =>
    route.fulfill({
      json: {
        lab_id: "l2",
        version: 1,
        engine: "governance-board",
        scorer: "client",
        card: card(LOCKED, "أول مجلس إدارة"),
        definition: {
          role: "أمين سر مجلس الإدارة",
          scenario: "بعد جولة استثمار، تحتاج الشركة مجلسًا منظمًا.",
          targets: ["مجلس متوازن بعضو مستقل"],
          constraints: [],
          phases: [],
          requirements: [],
          scoring: { dimensions: [] },
          recommendations: {},
          scenario_selection: "first",
          locale: "ar",
        },
        scenarios: [{ key: "main", title: "أول مجلس إدارة", weight: 1, sort_order: 0 }],
        scenario: null,
        access: lockedAccess([plan("p-1", "annual-full", "الخطة السنوية الشاملة")]),
      },
    }),
  );
}

test("the hub badges the free lab and locks the others", async ({ page }) => {
  await mockLabs(page);
  await page.goto("/labs");
  // The free lab leads the page as a banner (FreeLabBanner), not as a badged card.
  const banner = page.locator("section", { has: page.locator("#labs-free") });
  await expect(banner.getByRole("heading", { name: "أسبوع إطلاق المنتج" })).toBeVisible();
  await expect(banner.getByText("مجاني للجميع")).toBeVisible();
  await expect(banner.getByRole("link", { name: "ابدأ التجربة المجانية" })).toHaveAttribute("href", `/labs/${FREE}`);
  const locked = page.locator("article", { has: page.getByRole("heading", { name: "أول مجلس إدارة" }) });
  await expect(locked.getByText("ضمن الاشتراك")).toBeVisible();
  await expect(locked.getByRole("link")).toHaveAttribute("href", `/labs/${LOCKED}`);
});

test("a locked lab shows the paywall instead of the player", async ({ page }) => {
  await mockLabs(page);
  await page.goto(`/labs/${LOCKED}`);
  await expect(page.getByRole("heading", { name: "أول مجلس إدارة", level: 1 })).toBeVisible();
  await expect(page.getByText("أمين سر مجلس الإدارة")).toBeVisible();
  await expect(page.getByRole("link", { name: /الخطة السنوية الشاملة/ })).toContainText("كل المعامل");
  await expect(page.getByRole("link", { name: "اشترك لفتح المعمل" })).toHaveAttribute("href", `/subscriptions?lab=${LOCKED}`);
  await expect(page.getByRole("link", { name: /جرّب المعمل المجاني/ })).toHaveAttribute("href", `/labs/${FREE}`);
});

test("pricing highlights the plans that open the lab", async ({ page, request }) => {
  const plansResponse = await request.get("/api/b2c/subscriptions/plans?lang=ar");
  const plans = plansResponse.ok() ? ((await plansResponse.json()) as { plan_id: string; slug: string; title: string; audience_type: string; billing_interval: string }[]) : [];
  const target = plans.find((p) => p.audience_type === "individual");
  test.skip(!target, "no published individual plan on this stack");
  await page.route(`**/api/b2c/subscriptions/labs/${LOCKED}/plans`, (route) => route.fulfill({ json: [{ ...plan(target!.plan_id, target!.slug, target!.title), billing_interval: target!.billing_interval }] }));
  await page.route(`**/api/b2c/labs/${LOCKED}`, (route) => route.fulfill({ json: { card: card(LOCKED, "أول مجلس إدارة") } }));
  await page.goto(`/subscriptions?lab=${LOCKED}`);
  await expect(page.getByRole("status").filter({ hasText: "هذه الخطط تفتح معمل «أول مجلس إدارة»" })).toBeVisible();
  await expect(page.locator(`[aria-labelledby="plan-${target!.plan_id}"]`).getByText("تفتح المعمل")).toBeVisible();
});

const customer = { customer_id: "c-1", email: "plus@example.com", full_name: "مشترك بلس", preferred_locale: "ar", timezone: "Asia/Riyadh", status: "active" };
const plus = (id: string) => ({
  subscription_id: id,
  plan_id: "p-plus",
  plan_type: "full_library",
  plan_title: "ماستري بلس",
  audience_type: "individual",
  billing_interval: "month",
  status: "active",
  seat_limit: 1,
  cancel_at_period_end: false,
  current_period_start: "2026-12-01T00:00:00Z",
  current_period_end: "2027-12-01T00:00:00Z",
  plan_snapshot: {},
});

/** A signed-in Plus subscriber. `picked`: the lab is one of their picks; otherwise 9 picks are still open. */
async function mockSubscriber(page: Page, picked: boolean) {
  await mockLabs(page);
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { customer } }));
  const access = picked ? { state: "unlocked", reason: "subscription", unlock_plans: [] } : lockedAccess();
  await page.route("**/api/b2c/labs", (route) =>
    route.fulfill({ json: { total: 1, items: [{ ...card(LOCKED, "أول مجلس إدارة"), lab_id: "l2", version: 1, status: "published", scorer: "client", attempt_count: 0, best_score: null, is_free: false, access }] } }),
  );
  await page.route("**/api/b2c/subscriptions/me", (route) => route.fulfill({ json: [plus("s-1")] }));
  await page.route("**/api/b2c/subscriptions/me/s-1/labs", (route) =>
    route.fulfill({
      json: {
        subscription_id: "s-1", mode: "custom", allowance: 9, used: picked ? 9 : 0, remaining: picked ? 0 : 9, can_pick: true, included: [], selections: [],
        available: picked ? [] : [{ lab_id: "l2", slug: LOCKED, title: "أول مجلس إدارة", minutes: 15, category_name: "الحوكمة" }],
      },
    }),
  );
}

test("a lab the subscriber picked is open on the hub", async ({ page }) => {
  await mockSubscriber(page, true);
  await page.goto("/labs");
  const open = page.locator("article", { has: page.getByRole("heading", { name: "أول مجلس إدارة" }) });
  await expect(open.getByText("مفتوح باشتراكك")).toBeVisible();
  await expect(open.getByRole("link")).toHaveText("ابدأ");
});

test("a subscriber with picks left is sent to pick the lab, not to subscribe", async ({ page }) => {
  await mockSubscriber(page, false);
  await page.goto("/labs");
  await expect(page.getByText("متبقٍ لك 9 من 9 اختيارات")).toBeVisible();
  const toPick = page.locator("article", { has: page.getByRole("heading", { name: "أول مجلس إدارة" }) });
  await expect(toPick.getByText("متاح للاختيار")).toBeVisible();
  await expect(toPick.getByRole("link")).toHaveAttribute("href", "/students/subscription");
  await page.goto(`/labs/${LOCKED}`);
  await expect(page.getByRole("link", { name: "اختر المعمل من اشتراكك" })).toHaveAttribute("href", "/students/subscription");
  await expect(page.getByRole("link", { name: "اشترك لفتح المعمل" })).toHaveCount(0);
});

test("an expired access token is not answered as a guest", async ({ request, baseURL }) => {
  const labs = `${baseURL}/api/b2c/labs`;
  expect((await request.get(labs, { headers: { cookie: "b2c_session=1" } })).status()).toBe(401);
  expect((await request.get(labs)).status()).toBe(200);
});

test("the hub renews an expired session and asks again", async ({ page }) => {
  await mockSubscriber(page, true);
  let calls = 0;
  await page.route("**/api/b2c/labs", (route) => (++calls === 1 ? route.fulfill({ status: 401, json: { detail: "expired" } }) : route.fallback()));
  await page.goto("/labs");
  await expect(page.getByText("مفتوح باشتراكك")).toBeVisible();
  expect(calls).toBeGreaterThan(1);
});
