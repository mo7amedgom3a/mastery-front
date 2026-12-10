import { randomUUID } from "node:crypto";

import { expect, test, type APIRequestContext } from "@playwright/test";

import { customerApi, json, payOnStripe, signInCustomer, stripeCli, waitFor } from "./support";

/*
 * Launch item 1.3 — a subscription paid through Stripe (test mode) and driven by Stripe's own events.
 * The QA customer subscribes to the monthly individual plan on Stripe's hosted page; then:
 * - a failed renewal invoice (card that always fails) makes it past_due and suspends the plan's
 *   access; paying that invoice with a good card makes it active and gives the access back.
 * Stripe-side state is changed with the Stripe CLI (STRIPE_API_KEY = the backend's sk_test key), the
 * outcomes arrive through the developer's own `stripe listen`. The subscription is cancelled at the end.
 *
 * Not covered here: a natural monthly cycle (billing_reason=subscription_cycle). Stripe only moves
 * time with test clocks, which must be attached when the backend creates the Stripe customer.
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
});
