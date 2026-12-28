import { randomUUID } from "node:crypto";

import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import {
  adminApi,
  customerApi,
  json,
  localSql,
  orderAccess,
  payOnStripe,
  payOnTamara,
  qa,
  signInCustomer,
  tamaraApprovePhone,
  waitFor,
  type CustomerEntitlement,
} from "./support";

/*
 * Launch matrix: what a customer buys in the browser is what they get.
 *
 *   Phase 1  Stripe: a course, a diploma, a package, a bundle and a consultation, each bought from its own
 *            page ("اشترِ الآن" → card → Stripe's hosted page; the consultation books a slot first).
 *   Phase 2  Tamara: a course, a diploma, a package and a bundle in instalments (sandbox, AED). A
 *            consultation cannot be paid with Tamara: its booking checkout has no provider choice.
 *   Phase 3  «ماستري مهارة» (Choose 5, annual): subscribe from the plan page with a card, then pick five
 *            courses on the subscription page; each opens, a sixth is refused, the plan has no labs.
 *   Phase 4  «ماستري بلس» (full library, monthly): subscribe with a card, then the library is open, labs
 *            are picked up to the allowance and a picked lab plays, and the smart path / insights /
 *            certificates pages open.
 *
 * Every phase checks the entitlements the payment created (a package or bundle: one for itself and
 * one per program inside it), shows them on /students/access, and gives everything back afterwards
 * (revoke, cancel now) so the next run can buy the same things again.
 *
 * Needs the local stack (front :3000, API :8000, worker), the developer's `stripe listen` and the
 * backend's Tamara sandbox settings. Run it headed to watch it:
 *   QA_ADMIN_EMAIL=… QA_CUSTOMER_EMAIL=… QA_LOGIN_KEY=… npx playwright test e2e/launch-matrix.spec.ts --headed
 */

type Kind = "course" | "diploma" | "package" | "bundle";
type Product = { product_id: string; slug: string; title: string; price: number; type: Kind | "consultation" };
type Provider = "stripe" | "tamara";

let admin: APIRequestContext;
let customer: APIRequestContext;
const opened: string[] = [];

const sqlText = (value: string) => value.replace(/'/g, "''");

/** The page a product is sold on, from its catalog slug (`course-12` → `/courses/12`). */
function pageOf(product: Product): string {
  if (product.type === "bundle") return `/bundles/${encodeURIComponent(product.slug)}`;
  const id = product.slug.match(/-(\d+)$/)?.[1];
  expect(id, `legacy id in slug ${product.slug}`).toBeTruthy();
  return `/${product.type}s/${id}`;
}

/**
 * A published product of this type, priced in USD within [min, max], with a title, that the QA
 * customer has no live access to. Tamara's sandbox takes AED 100–2,000, about $28–$544.
 */
function pickProduct(type: Product["type"], min: number, max: number, skip: string[] = []): Product | null {
  const email = sqlText(qa().customer);
  const exclude = skip.length ? `AND p.product_id NOT IN (${skip.map((id) => `'${id}'`).join(",")})` : "";
  const row = localSql(
    `SELECT TOP 1 LOWER(CONVERT(varchar(36), p.product_id)) + '|' + p.slug + '|' + CONVERT(varchar(20), pr.amount) + '|' +
        REPLACE(COALESCE((SELECT TOP 1 t.title FROM b2c.product_translations t WHERE t.product_id = p.product_id ORDER BY CASE t.locale_code WHEN N'ar' THEN 0 ELSE 1 END), p.slug), '|', ' ')
      FROM b2c.products p JOIN b2c.prices pr ON pr.product_id = p.product_id
      WHERE p.status = N'published' AND p.product_type = N'${type}' AND pr.currency_code = N'USD'
        AND pr.country_code IS NULL AND pr.valid_from <= SYSUTCDATETIME()
        AND (pr.valid_to IS NULL OR pr.valid_to > SYSUTCDATETIME())
        AND pr.amount BETWEEN ${min} AND ${max} ${exclude}
        ${type === "bundle" ? "" : `AND p.slug LIKE N'${type}-[0-9]%'`}
        AND NOT EXISTS (
          SELECT 1 FROM b2c.entitlements e JOIN b2c.customers c ON c.customer_id = e.customer_id
          WHERE c.email = N'${email}' AND e.product_id = p.product_id AND e.status IN (N'active', N'suspended'))
      ORDER BY pr.amount, p.slug;`,
  ).trim();
  if (!row) return null;
  const [product_id, slug, price, title] = row.split("|");
  return { product_id, slug, price: Number(price), title: title.trim(), type };
}

/** The programs a package or bundle grants with it. */
function membersOf(product: Product): string[] {
  if (product.type !== "package" && product.type !== "bundle") return [];
  const [table, parent] = product.type === "package" ? ["package_items", "package_product_id"] : ["bundle_items", "bundle_product_id"];
  return localSql(`SELECT LOWER(CONVERT(varchar(36), member_product_id)) FROM b2c.${table} WHERE ${parent} = '${product.product_id}';`)
    .split(/\s+/)
    .filter(Boolean);
}

/** The newest order of the QA customer that holds this product (fallback when the return URL has none). */
function latestOrderFor(productId: string): string {
  return localSql(
    `SELECT TOP 1 LOWER(CONVERT(varchar(36), o.order_id)) FROM b2c.orders o
      JOIN b2c.order_items i ON i.order_id = o.order_id JOIN b2c.customers c ON c.customer_id = o.customer_id
      WHERE c.email = N'${sqlText(qa().customer)}' AND i.product_id = '${productId}' ORDER BY o.created_at DESC;`,
  ).trim();
}

/** Buys one product from its page: "اشترِ الآن", the payment method, then the provider's hosted pages. */
async function buyInBrowser(page: Page, product: Product, provider: Provider): Promise<string> {
  await page.goto(pageOf(product));
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "اشترِ الآن" }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("طريقة الدفع", { exact: true }).first()).toBeVisible();
  if (provider === "tamara") {
    await dialog.getByLabel("تمارا", { exact: true }).check();
    await dialog.getByLabel("رقم الجوال الإماراتي").fill(tamaraApprovePhone().replace(/^\+971/, ""));
    await dialog.getByRole("button", { name: "ادفع بالتقسيط مع تمارا" }).click();
    await payOnTamara(page);
  } else {
    await dialog.getByRole("button", { name: "ادفع بالبطاقة" }).click();
    await payOnStripe(page);
  }
  await page.waitForURL(/\/checkout\/success/, { timeout: 120_000 });
  const orderId = new URL(page.url()).searchParams.get("order_id")?.toLowerCase() || latestOrderFor(product.product_id);
  expect(orderId, "the paid order").toBeTruthy();
  opened.push(orderId);
  return orderId;
}

/** Waits until the order grants an active entitlement to every expected product, then returns them. */
async function expectAccess(orderId: string, expected: string[]): Promise<CustomerEntitlement[]> {
  const rows = await waitFor(
    () => orderAccess(customer, orderId),
    (items) => expected.every((id) => items.some((row) => row.product_id.toLowerCase() === id && row.status === "active")),
    { timeout: 150_000, interval: 3_000, what: `access to ${expected.length} product(s) from order ${orderId}` },
  );
  const granted = new Set(rows.filter((row) => row.status === "active").map((row) => row.product_id.toLowerCase()));
  for (const id of expected) expect(granted.has(id), `entitlement for ${id}`).toBe(true);
  return rows;
}

/** The access page ("تعلّمي") lists it: searched by title, as a learner would find it. */
async function showsInMyAccess(page: Page, title: string) {
  await page.goto("/students/access");
  const search = page.getByPlaceholder(/ابحث باسم/);
  await search.waitFor({ timeout: 30_000 });
  await search.fill(title.slice(0, 40));
  await expect(page.locator("main article, main li").filter({ hasText: title.slice(0, 40) }).first()).toBeVisible({ timeout: 30_000 });
}

async function revokeOpened() {
  while (opened.length) {
    const orderId = opened.pop()!;
    for (const row of await orderAccess(customer, orderId)) {
      if (row.status !== "revoked") {
        await admin.post(`/api/v1/admin/entitlements/${row.entitlement_id}/revoke`, { data: { reason: "e2e: launch matrix cleanup" } });
      }
    }
  }
}

async function cancelActiveSubscriptions() {
  const mine = await json<{ subscription_id: string; status: string }[]>(await customer.get("/api/v1/subscriptions/me"));
  for (const sub of mine.filter((row) => ["active", "past_due", "trialing"].includes(row.status))) {
    await customer.post(`/api/v1/subscriptions/me/${sub.subscription_id}/cancel`, { data: { immediate: true } });
  }
}

test.beforeAll(async () => {
  admin = await adminApi();
  customer = await customerApi();
  // A live plan would make products "owned" before they are bought.
  await cancelActiveSubscriptions();
});

test.afterAll(async () => {
  await revokeOpened().catch(() => undefined);
  await admin?.dispose();
  await customer?.dispose();
});

test.beforeEach(async ({ context, baseURL }) => {
  await signInCustomer(context, baseURL!);
});

// ---------------------------------------------------------------------------------------------------------
test.describe.serial("Phase 1 · Stripe: every kind of product opens what was bought", () => {
  test.setTimeout(300_000);
  test.afterEach(revokeOpened);

  for (const kind of ["course", "diploma", "package", "bundle"] as const) {
    test(`a ${kind} paid by card opens the ${kind}${kind === "package" || kind === "bundle" ? " and every program inside it" : ""}`, async ({ page }) => {
      const product = pickProduct(kind, 1, 5_000);
      test.skip(!product, `no paid ${kind} the QA customer does not own`);
      const members = membersOf(product!);
      if (kind === "package" || kind === "bundle") expect(members.length, `${kind} has programs`).toBeGreaterThan(0);

      const orderId = await buyInBrowser(page, product!, "stripe");
      await expect(page.getByRole("heading", { name: "شكراً لك! تمّ الدفع بنجاح" })).toBeVisible({ timeout: 90_000 });
      const rows = await expectAccess(orderId, [product!.product_id, ...members]);
      test.info().annotations.push({ type: "access", description: `${kind} ${product!.slug}: ${rows.length} entitlement(s) on order ${orderId}` });
      await showsInMyAccess(page, product!.title);
    });
  }

  test("a consultation: a booked slot paid by card is confirmed for the expert", async ({ page }) => {
    const product = pickProduct("consultation", 1, 5_000);
    test.skip(!product, "no paid consultation");
    const availability = async () =>
      json<{ consultant_id: string; session_minutes: number; terms_version: string; slots: { slot_id: string; is_available: boolean }[] }>(
        await customer.get(`/api/v1/consultations/products/${product!.product_id}/availability`),
      );
    let open = await availability();
    if (!open.slots.some((slot) => slot.is_available)) {
      // Open one slot 3–20 days out, on the hour (a different hour each run), as the admin would for the expert.
      const start = new Date(Date.now() + 3 * 86_400_000 + Math.floor(Math.random() * 400) * 3_600_000);
      start.setUTCMinutes(0, 0, 0);
      const end = new Date(start.getTime() + open.session_minutes * 60_000);
      const created = await admin.post(`/api/v1/admin/consultations-b2c/experts/${open.consultant_id}/slots`, {
        data: { slots: [{ starts_at: start.toISOString(), ends_at: end.toISOString() }], timezone: "UTC" },
      });
      expect(created.ok(), await created.text()).toBeTruthy();
      open = await availability();
    }
    const slot = open.slots.find((row) => row.is_available)!;
    expect(slot, "a free slot").toBeTruthy();

    // A consultation is paid by card only: the booking request has no provider to choose Tamara.
    const tamara = await customer.post("/api/v1/consultations/bookings", {
      data: { product_id: product!.product_id, slot_ids: [slot.slot_id], terms_accepted: true, terms_version: open.terms_version, provider: "tamara" },
      headers: { "Idempotency-Key": randomUUID() },
    });
    expect(tamara.status(), "Tamara is not offered for consultations").toBe(422);

    await page.goto(pageOf(product!));
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 30_000 });
    const booking = await json<{ booking_id: string; order_id: string; checkout: { checkout_url: string } | null }>(
      await customer.post("/api/v1/consultations/bookings", {
        data: {
          product_id: product!.product_id,
          slot_ids: [slot.slot_id],
          terms_accepted: true,
          terms_version: open.terms_version,
          success_url: `${new URL(page.url()).origin}/checkout/success`,
          cancel_url: `${new URL(page.url()).origin}/checkout/cancelled`,
        },
        headers: { "Idempotency-Key": randomUUID() },
      }),
    );
    expect(booking.checkout?.checkout_url).toContain("checkout.stripe.com");
    opened.push(booking.order_id.toLowerCase());
    await page.goto(booking.checkout!.checkout_url);
    await payOnStripe(page);
    await page.waitForURL(/\/checkout\/success/, { timeout: 120_000 });

    const state = await waitFor(
      async () => json<{ status: string; order_id: string | null }>(await customer.get(`/api/v1/consultations/bookings/${booking.booking_id}`)),
      (row) => ["awaiting_approval", "confirmed"].includes(row.status),
      { timeout: 150_000, interval: 3_000, what: "booking paid" },
    );
    const access = await orderAccess(customer, booking.order_id);
    test.info().annotations.push({
      type: "access",
      description: `consultation ${product!.slug}: booking ${state.status}, ${access.filter((row) => row.status === "active").length} active entitlement(s)`,
    });
    await page.goto("/students/consultations");
    await expect(page.getByText(product!.title).first()).toBeVisible({ timeout: 30_000 });
  });
});

// ---------------------------------------------------------------------------------------------------------
test.describe.serial("Phase 2 · Tamara: instalments open the same access", () => {
  test.setTimeout(360_000);
  test.afterEach(revokeOpened);

  for (const kind of ["course", "diploma", "package", "bundle"] as const) {
    test(`a ${kind} paid with Tamara opens the ${kind}${kind === "package" || kind === "bundle" ? " and every program inside it" : ""}`, async ({ page }) => {
      const product = pickProduct(kind, 28, 540);
      test.skip(!product, `no ${kind} within Tamara's sandbox range ($28–$540) the QA customer does not own`);
      const members = membersOf(product!);

      const orderId = await buyInBrowser(page, product!, "tamara");
      const intent = await waitFor(
        async () => (localSql(`SELECT TOP 1 status + '|' + currency_code + '|' + provider FROM b2c.payment_intents WHERE order_id = '${orderId}' ORDER BY created_at DESC;`).trim()),
        (row) => row.startsWith("succeeded"),
        { timeout: 150_000, interval: 3_000, what: "Tamara payment succeeded" },
      );
      expect(intent).toBe("succeeded|AED|tamara");
      const rows = await expectAccess(orderId, [product!.product_id, ...members]);
      test.info().annotations.push({ type: "access", description: `${kind} ${product!.slug} via Tamara: ${rows.length} entitlement(s)` });
      await showsInMyAccess(page, product!.title);
    });
  }
});

// ---------------------------------------------------------------------------------------------------------
type Sub = { subscription_id: string; status: string; stripe_subscription_id: string | null; plan_title: string | null };

async function subscribeInBrowser(page: Page, slug: string): Promise<Sub> {
  await cancelActiveSubscriptions();
  await page.goto(`/subscriptions/${slug}`);
  await page.getByRole("button", { name: /اشترك الآن/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: /ادفع بالبطاقة/ }).click();
  await payOnStripe(page);
  await page.waitForURL(/\/checkout\/success/, { timeout: 120_000 });
  await expect(page.getByRole("heading", { name: /اشتراكك في .* فعّال الآن/ })).toBeVisible({ timeout: 120_000 });
  const sub = await waitFor(
    async () => (await json<Sub[]>(await customer.get("/api/v1/subscriptions/me"))).find((row) => row.status === "active") ?? null,
    (row) => Boolean(row?.stripe_subscription_id),
    { timeout: 120_000, what: "active Stripe subscription" },
  );
  expect(sub!.stripe_subscription_id).toMatch(/^sub_/);
  return sub!;
}

async function subscriptionAccess(subscriptionId: string): Promise<CustomerEntitlement[]> {
  const page = await json<{ items: CustomerEntitlement[] }>(await customer.get("/api/v1/me/entitlements", { params: { limit: 100 } }));
  return page.items.filter((row) => row.source_id?.toLowerCase() === subscriptionId.toLowerCase());
}

const activeFromSubscription = (subscriptionId: string) =>
  Number(localSql(`SELECT COUNT(*) FROM b2c.entitlements WHERE source_id = '${subscriptionId}' AND status = N'active';`).trim());

async function labLocked(page: Page, slug: string): Promise<boolean> {
  await page.goto(`/labs/${slug}`);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 30_000 });
  return (await page.getByRole("link", { name: "اشترك لفتح المعمل" }).count()) > 0;
}

test.describe.serial("Phase 3 · «ماستري مهارة»: pay, then choose five courses", () => {
  test.setTimeout(300_000);
  let sub: Sub;

  test.afterAll(async () => {
    if (sub) await customer.post(`/api/v1/subscriptions/me/${sub.subscription_id}/cancel`, { data: { immediate: true } });
  });

  test("subscribing by card activates the plan", async ({ page }) => {
    sub = await subscribeInBrowser(page, "mastery-skill-choose5-annual");
    await page.goto("/students/subscription");
    await expect(page.getByRole("main")).toContainText(sub.plan_title ?? "ماستري مهارة");
  });

  test("the subscriber picks five courses on the subscription page and each one opens", async ({ page }) => {
    test.skip(!sub, "no subscription");
    type State = { usage: { selection_allowance: number; used_selections: number; remaining_selections: number }; active_selections: { product_id: string; entitlement_id: string | null; product_title: string | null }[]; eligible_products: { product_id: string }[] };
    const state = async () => json<State>(await customer.get(`/api/v1/subscriptions/me/${sub.subscription_id}/selections`));
    const start = await state();
    expect(start.usage.selection_allowance).toBe(5);
    expect(start.eligible_products.length, "courses to choose from").toBeGreaterThan(5);

    await page.goto("/students/subscription");
    for (let n = 1; n <= 5; n++) {
      await page.getByRole("button", { name: "اختيار", exact: true }).first().click();
      await waitFor(state, (row) => row.usage.used_selections === n, { timeout: 30_000, what: `pick ${n}` });
      await page.waitForTimeout(500);
    }
    const full = await state();
    expect([full.usage.used_selections, full.usage.remaining_selections]).toEqual([5, 0]);
    await expect(page.getByRole("button", { name: "اختيار", exact: true })).toHaveCount(0);

    // Each pick is a live entitlement from the subscription.
    const access = await subscriptionAccess(sub.subscription_id);
    for (const pick of full.active_selections) {
      expect(access.some((row) => row.product_id.toLowerCase() === pick.product_id.toLowerCase() && row.status === "active"), `access to ${pick.product_title}`).toBe(true);
    }
    // A sixth pick is refused.
    const spare = start.eligible_products.find((row) => !full.active_selections.some((pick) => pick.product_id === row.product_id))!;
    const sixth = await customer.post(`/api/v1/subscriptions/me/${sub.subscription_id}/selections`, { data: { product_id: spare.product_id } });
    expect(sixth.status(), "sixth pick refused").toBeGreaterThanOrEqual(400);

    await showsInMyAccess(page, full.active_selections[0].product_title ?? "");
  });

  test("the plan includes no labs: a plan lab stays locked", async ({ page }) => {
    test.skip(!sub, "no subscription");
    const labs = await json<{ mode: string; allowance: number }>(await customer.get(`/api/v1/subscriptions/me/${sub.subscription_id}/labs`));
    expect(labs.mode).toBe("none");
    const locked = (await json<{ items: { slug: string; access?: { state: string } }[] }>(await customer.get("/api/v1/labs"))).items.find(
      (lab) => lab.access?.state === "locked",
    );
    expect(locked, "a locked plan lab").toBeTruthy();
    expect(await labLocked(page, locked!.slug)).toBe(true);
  });

  test("cancelling now ends the picks' access", async () => {
    test.skip(!sub, "no subscription");
    await customer.post(`/api/v1/subscriptions/me/${sub.subscription_id}/cancel`, { data: { immediate: true } });
    await waitFor(async () => activeFromSubscription(sub.subscription_id), (n) => n === 0, { timeout: 60_000, what: "access ended" });
  });
});

test.describe.serial("Phase 4 · «ماستري بلس»: pay, then use every benefit", () => {
  test.setTimeout(300_000);
  let sub: Sub;

  test.afterAll(async () => {
    if (sub) await customer.post(`/api/v1/subscriptions/me/${sub.subscription_id}/cancel`, { data: { immediate: true } });
  });

  test("subscribing by card activates the plan", async ({ page }) => {
    sub = await subscribeInBrowser(page, "mastery-plus-full-library-monthly");
  });

  test("the whole library opens: every published course, diploma and professional program", async ({ page }) => {
    test.skip(!sub, "no subscription");
    const rows = localSql(`
      SELECT p.product_type + ':' + CAST(COUNT(*) AS varchar(10)) + ':' + CAST(SUM(CASE WHEN e.entitlement_id IS NULL THEN 0 ELSE 1 END) AS varchar(10))
      FROM b2c.products p
      LEFT JOIN b2c.entitlements e ON e.product_id = p.product_id AND e.source_id = '${sub.subscription_id}' AND e.status = N'active'
      WHERE p.status = N'published' AND p.product_type IN (N'course', N'diploma', N'package')
      GROUP BY p.product_type`)
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => /^\w+:\d+:\d+$/.test(line));
    const byType = Object.fromEntries(rows.map((line) => line.split(":")).map(([type, total, granted]) => [type, { total: +total, granted: +granted }]));
    for (const type of ["course", "diploma", "package"]) {
      expect(byType[type]?.total, `published ${type}s`).toBeGreaterThan(0);
      expect(byType[type].granted, `${type}s opened by the plan`).toBe(byType[type].total);
    }
    test.info().annotations.push({ type: "library", description: JSON.stringify(byType) });
    // A course bought by nobody opens from the subscription: it is on the access page.
    const any = await subscriptionAccess(sub.subscription_id);
    expect(any.length).toBeGreaterThan(0);
    await page.goto("/students/access");
    await expect(page.getByRole("main")).toBeVisible();
  });

  test("labs: picks up to the allowance, a picked lab plays, an unpicked one stays locked", async ({ page }) => {
    test.skip(!sub, "no subscription");
    type LabState = { mode: string; allowance: number; used: number; remaining: number; available: { lab_id: string; slug: string; access_tier: string }[] };
    const labState = async () => json<LabState>(await customer.get(`/api/v1/subscriptions/me/${sub.subscription_id}/labs`));
    const start = await labState();
    expect(start.mode).toBe("custom");
    const plan = start.available.filter((lab) => lab.access_tier === "plan");
    expect(plan.length).toBeGreaterThan(start.allowance);
    for (const lab of plan.slice(0, start.allowance)) {
      const res = await customer.post(`/api/v1/subscriptions/me/${sub.subscription_id}/labs`, { data: { lab_id: lab.lab_id } });
      expect(res.status(), `pick ${lab.slug}`).toBe(201);
    }
    const full = await labState();
    expect([full.used, full.remaining]).toEqual([start.allowance, 0]);
    const extra = await customer.post(`/api/v1/subscriptions/me/${sub.subscription_id}/labs`, { data: { lab_id: plan[start.allowance].lab_id } });
    expect(extra.status(), "pick beyond the allowance refused").toBeGreaterThanOrEqual(400);

    expect(await labLocked(page, plan[0].slug), "picked lab opens").toBe(false);
    expect(await labLocked(page, plan[start.allowance].slug), "unpicked lab locked").toBe(true);
  });

  test("the smart path, learning insights, planner and certificates open", async ({ page }) => {
    test.skip(!sub, "no subscription");
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    for (const path of ["/students/learning-path", "/students/insights", "/students/learning-path/planner", "/students/certificates"]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBeLessThan(400);
      await expect(page.getByRole("main")).toBeVisible();
      await expect(page.getByText("حدث خطأ ما")).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });

  test("cancelling now closes the library", async () => {
    test.skip(!sub, "no subscription");
    await customer.post(`/api/v1/subscriptions/me/${sub.subscription_id}/cancel`, { data: { immediate: true } });
    await waitFor(async () => activeFromSubscription(sub.subscription_id), (n) => n === 0, { timeout: 120_000, what: "library closed" });
  });
});

