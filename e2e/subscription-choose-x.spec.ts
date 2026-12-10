import { randomUUID } from "node:crypto";

import { expect, test, type APIRequestContext } from "@playwright/test";

import { customerApi, json, signInCustomer } from "./support";

/*
 * Launch item 1.3 — a Choose-X plan (pick N courses for the period). The QA customer gets the
 * individual "choose 5" plan through the development activation (payment itself is covered by
 * subscription-stripe.spec), then:
 * - picking a course opens it, and the dashboard shows it as chosen;
 * - picks stop at the allowance;
 * - a course not started yet can be swapped for another (the old access closes, the new opens);
 * - a course already started cannot be swapped.
 * The subscription is cancelled at the end.
 */

type Selection = { product_id: string; entitlement_id: string | null; status: string; learning_started: boolean; product_title: string | null };
type State = {
  usage: { selection_allowance: number; used_selections: number; remaining_selections: number };
  active_selections: Selection[];
  eligible_products: { product_id: string; title?: string | null }[];
};
type Entitlement = { entitlement_id: string; product_id: string; source_id: string | null; status: string };

let customer: APIRequestContext;
let subscriptionId = "";

const state = async () => json<State>(await customer.get(`/api/v1/subscriptions/me/${subscriptionId}/selections`));
const pick = (productId: string) => customer.post(`/api/v1/subscriptions/me/${subscriptionId}/selections`, { data: { product_id: productId } });

async function accessTo(productId: string): Promise<Entitlement[]> {
  const page = await json<{ items: Entitlement[] }>(await customer.get("/api/v1/me/entitlements", { params: { limit: 100 } }));
  return page.items.filter(
    (row) => row.product_id.toLowerCase() === productId.toLowerCase() && row.source_id?.toLowerCase() === subscriptionId.toLowerCase(),
  );
}

test.describe.serial("a Choose-X subscription", () => {
  test.beforeAll(async () => {
    customer = await customerApi();
    const mine = await json<{ subscription_id: string; status: string }[]>(await customer.get("/api/v1/subscriptions/me"));
    for (const sub of mine.filter((row) => ["active", "past_due"].includes(row.status))) {
      await customer.post(`/api/v1/subscriptions/me/${sub.subscription_id}/cancel`, { data: { immediate: true } });
    }
    const plans = await json<{ plan_id: string; plan_type: string; audience_type: string }[]>(
      await customer.get("/api/v1/subscriptions/plans", { params: { audience_type: "individual" } }),
    );
    const plan = plans.find((row) => row.plan_type === "choose_x");
    expect(plan, "a published individual choose_x plan").toBeTruthy();
    const checkout = await json<{ order_id: string }>(
      await customer.post("/api/v1/subscriptions/checkout", {
        data: { plan_id: plan!.plan_id, success_url: "http://localhost:3000/", cancel_url: "http://localhost:3000/" },
        headers: { "Idempotency-Key": randomUUID() },
      }),
    );
    const subs = await json<{ subscription_id: string }[]>(await customer.post(`/api/v1/subscriptions/dev/activate-order/${checkout.order_id}`));
    subscriptionId = subs[0].subscription_id;
  });

  test.afterAll(async () => {
    if (subscriptionId) await customer.post(`/api/v1/subscriptions/me/${subscriptionId}/cancel`, { data: { immediate: true } });
    await customer?.dispose();
  });

  test("picking a course opens it and the dashboard shows it chosen", async ({ page, context, baseURL }) => {
    const before = await state();
    expect(before.usage.used_selections).toBe(0);
    expect(before.eligible_products.length).toBeGreaterThan(before.usage.selection_allowance);
    const first = before.eligible_products[0].product_id;

    expect((await pick(first)).status()).toBe(201);
    const after = await state();
    expect(after.usage.used_selections).toBe(1);
    expect(after.usage.remaining_selections).toBe(before.usage.selection_allowance - 1);
    const chosen = after.active_selections.find((row) => row.product_id.toLowerCase() === first.toLowerCase())!;
    expect((await accessTo(first)).some((row) => row.status === "active")).toBe(true);

    await signInCustomer(context, baseURL!);
    await page.goto("/students/subscription");
    await expect(page.locator("main").getByText(chosen.product_title!).first()).toBeVisible({ timeout: 30_000 });
  });

  test("picks stop at the allowance", async () => {
    const current = await state();
    const chosen = new Set(current.active_selections.map((row) => row.product_id.toLowerCase()));
    const rest = current.eligible_products.filter((row) => !chosen.has(row.product_id.toLowerCase()));
    for (const product of rest.slice(0, current.usage.remaining_selections)) {
      expect((await pick(product.product_id)).status()).toBe(201);
    }
    const full = await state();
    expect(full.usage.remaining_selections).toBe(0);
    const extra = rest[full.usage.selection_allowance]; // one beyond what was picked
    const refused = await pick(extra.product_id);
    expect(refused.status(), await refused.text()).toBeGreaterThanOrEqual(400);
    expect(refused.status()).toBeLessThan(500);
    expect((await accessTo(extra.product_id)).filter((row) => row.status === "active")).toHaveLength(0);
  });

  test("a course not started yet can be swapped; a started one cannot", async () => {
    const current = await state();
    const chosen = new Set(current.active_selections.map((row) => row.product_id.toLowerCase()));
    const [swapOut, keep] = current.active_selections;
    const swapIn = current.eligible_products.find((row) => !chosen.has(row.product_id.toLowerCase()))!;

    const swapped = await customer.post(`/api/v1/subscriptions/me/${subscriptionId}/selections/replace`, {
      data: { old_product_id: swapOut.product_id, new_product_id: swapIn.product_id },
    });
    expect(swapped.status(), await swapped.text()).toBe(200);
    expect((await accessTo(swapIn.product_id)).some((row) => row.status === "active")).toBe(true);
    expect((await accessTo(swapOut.product_id)).some((row) => row.status === "active")).toBe(false);

    // The learner opens `keep` in the LMS; after that it is locked in for the period.
    await json(await customer.post(`/api/v1/subscriptions/me/${subscriptionId}/selections/learning-started`, { data: { product_id: keep.product_id } }));
    const locked = await customer.post(`/api/v1/subscriptions/me/${subscriptionId}/selections/replace`, {
      data: { old_product_id: keep.product_id, new_product_id: swapOut.product_id },
    });
    expect(locked.status(), await locked.text()).toBeGreaterThanOrEqual(400);
    expect(locked.status()).toBeLessThan(500);
    expect((await accessTo(keep.product_id)).some((row) => row.status === "active")).toBe(true);
  });
});
