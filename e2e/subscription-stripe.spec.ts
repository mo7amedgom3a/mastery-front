import { randomUUID } from "node:crypto";

import { expect, test, type APIRequestContext } from "@playwright/test";

import { customerApi, json, localSql, payOnStripe, signInCustomer, stripeCli, waitFor } from "./support";

/*
 * Launch item 1.3 — a subscription paid through Stripe (test mode) and driven by Stripe's own events.
 * The QA customer subscribes to the monthly individual plan on Stripe's hosted page; then:
 * - a failed renewal invoice (card that always fails) makes it past_due and suspends the plan's
 *   access; paying that invoice with a good card makes it active and gives the access back.
 * Stripe-side state is changed with the Stripe CLI (STRIPE_API_KEY = the backend's sk_test key), the
 * outcomes arrive through the developer's own `stripe listen`. The subscription is cancelled at the end.
 *
 * - natural monthly cycles (billing_reason=subscription_cycle): Stripe only moves time on a test
 *   clock, and a clock must be set when a Stripe customer is created — Checkout creates its own
 *   customer without one. So the test makes a twin subscription (same price and metadata) for a
 *   customer on a test clock, points our row at it (local SQL), and advances the clock: one paid
 *   cycle extends the period and the access, the next cycle with a failing card makes it past_due.
 */

type Subscription = {
  subscription_id: string;
  stripe_subscription_id: string | null;
  status: string;
  current_period_start: string;
  current_period_end: string;
  plan_title: string | null;
};
type Entitlement = { source_id: string | null; status: string };

let customer: APIRequestContext;
let subscriptionId = "";
let stripeSubscriptionId = "";
let testClockId = "";
let twinProductId = "";

type StripeSub = {
  id: string;
  customer: string;
  status: string;
  metadata: Record<string, string>;
  items: {
    data: {
      price: { id: string; unit_amount: number; currency: string; recurring: { interval: string; interval_count: number } };
      current_period_end: number;
    }[];
  };
};

/** Moves a Stripe test clock and waits until Stripe has run everything due by then. */
async function advanceClock(clockId: string, frozenTime: number): Promise<void> {
  stripeCli("post", `/v1/test_helpers/test_clocks/${clockId}/advance`, "-d", `frozen_time=${frozenTime}`);
  await waitFor(
    async () => stripeJson<{ status: string }>("get", `/v1/test_helpers/test_clocks/${clockId}`),
    (clock) => clock.status === "ready",
    { timeout: 120_000, interval: 3_000, what: "test clock ready" },
  );
}

const days = (iso: string) => new Date(`${iso}${/Z|[+-]\d\d:?\d\d$/.test(iso) ? "" : "Z"}`).getTime() / 86_400_000;

const current = async () => json<Subscription>(await customer.get(`/api/v1/subscriptions/me/${subscriptionId}`));

async function planAccess(): Promise<Entitlement[]> {
  const page = await json<{ items: Entitlement[] }>(await customer.get("/api/v1/me/entitlements", { params: { limit: 100 } }));
  return page.items.filter((row) => row.source_id?.toLowerCase() === subscriptionId.toLowerCase());
}

function stripeJson<T>(...args: string[]): T {
  return JSON.parse(stripeCli(...args)) as T;
}

test.describe.serial("a Stripe-billed subscription", () => {
  test.setTimeout(180_000);

  test.beforeAll(async () => {
    customer = await customerApi();
    // One live individual subscription per customer: end leftovers from earlier runs first.
    const mine = await json<Subscription[]>(await customer.get("/api/v1/subscriptions/me"));
    for (const sub of mine.filter((row) => ["active", "past_due"].includes(row.status))) {
      await customer.post(`/api/v1/subscriptions/me/${sub.subscription_id}/cancel`, { data: { immediate: true } });
    }
  });

  test.afterAll(async () => {
    if (testClockId) {
      // Deleting the clock deletes its customer and the twin subscription with it.
      try {
        stripeCli("delete", `/v1/test_helpers/test_clocks/${testClockId}`);
      } catch {
        // best effort
      }
    }
    if (twinProductId) {
      try {
        stripeCli("post", `/v1/products/${twinProductId}`, "-d", "active=false");
      } catch {
        // best effort
      }
    }
    if (subscriptionId) {
      const state = await current().catch(() => null);
      if (state && ["active", "past_due"].includes(state.status)) {
        await customer.post(`/api/v1/subscriptions/me/${subscriptionId}/cancel`, { data: { immediate: true } });
      }
    }
    await customer?.dispose();
  });

  test("subscribing on Stripe activates the plan and opens its programs", async ({ page, context, baseURL }) => {
    await signInCustomer(context, baseURL!);
    const plans = await json<{ plan_id: string; plan_type: string; billing_interval: string }[]>(
      await customer.get("/api/v1/subscriptions/plans", { params: { audience_type: "individual" } }),
    );
    const plan = plans.find((row) => row.plan_type === "standard" && row.billing_interval === "month") ?? plans[0];
    expect(plan, "a published individual plan").toBeTruthy();
    const checkout = await json<{ order_id: string; checkout_url: string }>(
      await customer.post("/api/v1/subscriptions/checkout", {
        data: { plan_id: plan.plan_id, success_url: `${baseURL}/checkout/success`, cancel_url: `${baseURL}/checkout/cancelled` },
        headers: { "Idempotency-Key": randomUUID() },
      }),
    );
    await page.goto(checkout.checkout_url);
    await payOnStripe(page);
    await page.waitForURL(/\/checkout\/success/, { timeout: 60_000 });
    await expect(page.getByRole("heading", { name: /اشتراكك في .* فعّال الآن/ })).toBeVisible({ timeout: 90_000 });

    const sub = await waitFor(
      async () => (await json<Subscription[]>(await customer.get("/api/v1/subscriptions/me"))).find((row) => row.status === "active") ?? null,
      (row) => Boolean(row?.stripe_subscription_id),
      { timeout: 90_000, what: "active Stripe subscription" },
    );
    subscriptionId = sub!.subscription_id;
    stripeSubscriptionId = sub!.stripe_subscription_id!;
    expect(stripeSubscriptionId).toMatch(/^sub_/);
    await waitFor(planAccess, (rows) => rows.some((row) => row.status === "active"), { what: "the plan's access" });

    await page.goto("/students/subscription");
    await expect(page.locator("main article").first()).toContainText(sub!.plan_title ?? "");
  });

  test("a failed renewal suspends access until the invoice is paid", async ({ page, context, baseURL }) => {
    test.skip(!stripeSubscriptionId, "needs the subscription from the previous test");
    const stripeSub = stripeJson<{ customer: string }>("subscriptions", "retrieve", stripeSubscriptionId);
    const failing = stripeJson<{ id: string }>("payment_methods", "attach", "pm_card_chargeCustomerFail", "--customer", stripeSub.customer);

    // An invoice on this subscription, paid with a card that always fails → invoice.payment_failed.
    stripeCli("invoiceitems", "create", "--customer", stripeSub.customer, "--subscription", stripeSubscriptionId, "--amount", "500", "--currency", "usd");
    const invoice = stripeJson<{ id: string }>(
      "invoices", "create", "--customer", stripeSub.customer, "--subscription", stripeSubscriptionId, "--collection-method", "charge_automatically", "--auto-advance=false",
    );
    stripeCli("invoices", "finalize_invoice", invoice.id);
    // Expected to be declined, which is the point; any other error fails the test.
    expect(() => stripeCli("invoices", "pay", invoice.id, "--payment-method", failing.id)).toThrow(/card_declined|declined/i);
    await waitFor(current, (row) => row.status === "past_due", { timeout: 90_000, what: "past_due after invoice.payment_failed" });
    await waitFor(planAccess, (rows) => rows.length > 0 && rows.every((row) => row.status === "suspended"), { what: "plan access suspended" });

    await signInCustomer(context, baseURL!);
    await page.goto("/students/subscription");
    const card = page.locator("main article").first();
    await expect(card.getByText("متأخر السداد")).toBeVisible();
    await expect(card.getByRole("status").filter({ hasText: "تعذّر تجديد اشتراكك" })).toBeVisible();

    // The customer fixes the card: the same invoice paid → invoice.paid → active, access back.
    const good = stripeJson<{ id: string }>("payment_methods", "attach", "pm_card_visa", "--customer", stripeSub.customer);
    stripeCli("invoices", "pay", invoice.id, "--payment-method", good.id);
    await waitFor(current, (row) => row.status === "active", { timeout: 90_000, what: "active again after invoice.paid" });
    await waitFor(planAccess, (rows) => rows.length > 0 && rows.every((row) => row.status === "active"), { what: "plan access restored" });
    await page.reload();
    await expect(page.locator("main article").first().getByText("تعذّر تجديد اشتراكك")).toHaveCount(0);
  });

  test("monthly cycles on a Stripe test clock: a paid renewal extends access, a failed one suspends it", async () => {
    test.skip(!stripeSubscriptionId, "needs the subscription from the first test");
    test.setTimeout(420_000);
    const original = stripeJson<StripeSub>("subscriptions", "retrieve", stripeSubscriptionId);
    const price = original.items.data[0].price;
    const now = Math.floor(Date.now() / 1000);

    // A customer on a test clock with a working card, and a twin of the checkout's subscription.
    testClockId = stripeJson<{ id: string }>("post", "/v1/test_helpers/test_clocks", "-d", `frozen_time=${now}`, "-d", "name=e2e renewal").id;
    const clockCustomer = stripeJson<{ id: string }>("post", "/v1/customers", "-d", `test_clock=${testClockId}`, "-d", "name=e2e renewal").id;
    const card = stripeJson<{ id: string }>("payment_methods", "attach", "pm_card_visa", "--customer", clockCustomer).id;
    const twinProduct = stripeJson<{ id: string }>("post", "/v1/products", "-d", "name=e2e renewal (test clock)").id;
    twinProductId = twinProduct;
    stripeCli("post", `/v1/customers/${clockCustomer}`, "-d", `invoice_settings[default_payment_method]=${card}`);
    const twin = stripeJson<StripeSub>(
      "post", "/v1/subscriptions",
      "-d", `customer=${clockCustomer}`,
      // Checkout bills an inline price on an archived product: same amount and interval on a test product.
      "-d", `items[0][price_data][product]=${twinProduct}`,
      "-d", `items[0][price_data][currency]=${price.currency}`,
      "-d", `items[0][price_data][unit_amount]=${price.unit_amount}`,
      "-d", `items[0][price_data][recurring][interval]=${price.recurring.interval}`,
      "-d", `items[0][price_data][recurring][interval_count]=${price.recurring.interval_count}`,
      ...Object.entries(original.metadata).flatMap(([key, value]) => ["-d", `metadata[${key}]=${value}`]),
    );
    expect(twin.status).toBe("active");

    // Point our row at the twin, then end the checkout's own subscription on Stripe (its events no longer match a row).
    localSql(
      `UPDATE b2c.subscriptions SET stripe_subscription_id = N'${twin.id}', stripe_customer_id = N'${clockCustomer}' WHERE subscription_id = '${subscriptionId}';`,
    );
    stripeCli("delete", `/v1/subscriptions/${stripeSubscriptionId}`, "--confirm");
    stripeSubscriptionId = twin.id;
    const before = await current();
    expect(before.status).toBe("active");

    // 1) The first monthly cycle is charged: invoice.paid (subscription_cycle) moves our period by a month.
    const firstEnd = twin.items.data[0].current_period_end;
    await advanceClock(testClockId, firstEnd + 2 * 3600);
    const cycleInvoices = stripeJson<{ data: { billing_reason: string; status: string }[] }>(
      "get", "/v1/invoices", "-d", `subscription=${twin.id}`, "-d", "limit=5",
    );
    expect(cycleInvoices.data.some((row) => row.billing_reason === "subscription_cycle" && row.status === "paid")).toBe(true);
    const renewed = await waitFor(
      current,
      (row) => days(row.current_period_end) - days(before.current_period_end) > 25,
      { timeout: 120_000, what: "current_period_end moved a month after the paid cycle" },
    );
    expect(renewed.status).toBe("active");
    await waitFor(planAccess, (rows) => rows.length > 0 && rows.every((row) => row.status === "active"), { what: "plan access still active" });

    // 2) The next cycle with a card that always fails: invoice.payment_failed → past_due, access suspended.
    const failing = stripeJson<{ id: string }>("payment_methods", "attach", "pm_card_chargeCustomerFail", "--customer", clockCustomer).id;
    stripeCli("post", `/v1/customers/${clockCustomer}`, "-d", `invoice_settings[default_payment_method]=${failing}`);
    const secondEnd = stripeJson<StripeSub>("subscriptions", "retrieve", twin.id).items.data[0].current_period_end;
    expect(secondEnd).toBeGreaterThan(firstEnd);
    await advanceClock(testClockId, secondEnd + 2 * 3600);
    await waitFor(current, (row) => row.status === "past_due", { timeout: 120_000, what: "past_due after the failed cycle" });
    await waitFor(planAccess, (rows) => rows.length > 0 && rows.every((row) => row.status === "suspended"), { what: "plan access suspended" });

    // Leave nothing billable behind: cancel ours (cancels the twin on Stripe); afterAll deletes the clock.
    await customer.post(`/api/v1/subscriptions/me/${subscriptionId}/cancel`, { data: { immediate: true } });
  });
});
