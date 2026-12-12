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
