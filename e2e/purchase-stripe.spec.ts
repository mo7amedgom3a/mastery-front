import { randomUUID } from "node:crypto";

import { expect, test, type APIRequestContext } from "@playwright/test";

import {
  adminApi,
  customerApi,
  json,
  localSql,
  payOnStripe,
  qa,
  signInCustomer,
  stripeCards,
  stripeCli,
  stripeForm,
  submitStripe,
  triggerLocalSchedule,
  waitFor,
} from "./support";

/*
 * Launch item 1.1 / 1.2: a real Stripe (test mode) purchase of a course, end to end.
 * The QA customer starts a checkout for a paid course it does not own, pays on Stripe's hosted page,
 * comes back to /checkout/success, and the course appears on /students/access. Failure and
 * durability paths: a declined card (then a retry in the same session), an expired session, and a
 * replayed webhook (still one order, one access).
 *
 * Needs the local stack (front :3000, API :8000, unified worker) and the developer's own
 * `stripe listen --forward-to :8000/api/v1/payments/webhooks/stripe` on the backend's sandbox.
 * Every access a test opens is revoked afterwards so the course can be bought again next run.
 */

type Intent = { status: string; order_id: string; provider_session_id: string | null; failure_code: string | null };
type Entitlement = { entitlement_id: string; source_id: string; status: string; product_id: string };
type Session = { order_id: string; payment_intent_id: string; checkout_url: string; amount_minor: number };
type Notice = { kind: string; data: { order_id?: string } | null };

let admin: APIRequestContext;
let customer: APIRequestContext;
let course: { product_id: string; title: string } | null = null;
const opened: string[] = [];

async function pickCourse(): Promise<{ product_id: string; title: string } | null> {
  const customers = await json<{ items: { ref: string; email: string | null; source: string }[] }>(
    await admin.get("/api/v1/admin/customers", { params: { query: qa().customer, limit: 5 } }),
  );
  const ref = customers.items.find((row) => row.source === "b2c" && row.email?.toLowerCase() === qa().customer.toLowerCase())!.ref;
  const options = await json<{ product_id: string; owned: boolean; title: string | null }[]>(
    await admin.get(`/api/v1/admin/customers/${ref}/grant-options`, { params: { product_type: "course", limit: 50 } }),
  );
  for (const option of options.filter((row) => !row.owned && row.title)) {
    const quote = await customer.post("/api/v1/checkout/product-quote", { data: { product_id: option.product_id } });
    if (!quote.ok()) continue;
    const body = (await quote.json()) as { total_amount_minor: number; currency_code: string };
    if (body.total_amount_minor >= 100 && body.currency_code === "USD") return { product_id: option.product_id, title: option.title! };
  }
  return null;
}

async function startCheckout(baseURL: string): Promise<Session> {
  return json<Session>(
    await customer.post("/api/v1/checkout/sessions", {
      data: {
        product_id: course!.product_id,
        provider: "stripe",
        success_url: `${baseURL}/checkout/success`,
        cancel_url: `${baseURL}/checkout/cancelled`,
      },
      headers: { "Idempotency-Key": randomUUID() },
    }),
  );
}

// The payments worker's stale-checkout sweep (app/modules/payments/schedules.py), keyed by task queue.
const STALE_SWEEP_SCHEDULE = `payment-stale-sweep-${process.env.E2E_PAYMENT_TASK_QUEUE ?? "mastery-b2c-payments-local"}`;

/**
 * Puts a checkout back into the state a missed `checkout.session.expired` webhook leaves behind:
 * Stripe says expired, our rows still say «بانتظار الدفع», and the intent's workflow stopped polling
 * long ago (updated_at an hour back, past the 30-minute window plus grace).
 */
function forgetExpiry(paymentIntentId: string, orderId: string): void {
  localSql(
    `UPDATE b2c.payment_intents SET status = N'pending', updated_at = '${new Date(Date.now() - 3_600_000).toISOString().slice(0, 19)}' WHERE payment_intent_id = '${paymentIntentId}';` +
      ` UPDATE b2c.payment_attempts SET status = N'pending', failure_code = NULL, failure_message = NULL WHERE payment_intent_id = '${paymentIntentId}';` +
      ` UPDATE b2c.orders SET status = N'pending_payment' WHERE order_id = '${orderId}';`,
  );
}

async function expiredCheckout(baseURL: string): Promise<Session> {
  const session = await startCheckout(baseURL);
  opened.push(session.order_id);
  stripeCli("post", `/v1/checkout/sessions/${(await intentOf(session.payment_intent_id)).provider_session_id}/expire`);
  // Let the normal webhook path finish first, so its workflow is done before the state is rewound.
  await waitFor(
    () => intentOf(session.payment_intent_id),
    (row) => row.status === "cancelled",
    { what: "intent cancelled by checkout.session.expired" },
  );
  forgetExpiry(session.payment_intent_id, session.order_id);
  expect((await intentOf(session.payment_intent_id)).status).toBe("pending");
  return session;
}

const intentOf = async (id: string) => json<Intent>(await customer.get(`/api/v1/payments/intents/${id}`));

async function accessFor(orderId: string): Promise<Entitlement[]> {
  const page = await json<{ items: Entitlement[] }>(await customer.get("/api/v1/me/entitlements", { params: { limit: 100 } }));
  return page.items.filter((row) => row.source_id === orderId);
}

test.describe.serial("buying a course with Stripe", () => {
  test.beforeAll(async () => {
    admin = await adminApi();
    customer = await customerApi();
    course = await pickCourse();
  });

  test.beforeEach(() => {
    test.skip(!course, "no paid course left that the QA customer does not own");
  });

  test.afterEach(async () => {
    // Give the course back so the next test (and the next run) can buy it again.
    while (opened.length) {
      const orderId = opened.pop()!;
      for (const row of await accessFor(orderId)) {
        if (row.status !== "revoked") {
          await admin.post(`/api/v1/admin/entitlements/${row.entitlement_id}/revoke`, { data: { reason: "e2e: purchase cleanup" } });
        }
      }
    }
  });

  test.afterAll(async () => {
    await admin?.dispose();
    await customer?.dispose();
  });

  test("a card payment opens the course and the success page confirms it", async ({ page, context, baseURL }) => {
    await signInCustomer(context, baseURL!);
    const session = await startCheckout(baseURL!);
    opened.push(session.order_id);
    expect(session.checkout_url).toContain("checkout.stripe.com");

    await page.goto(session.checkout_url);
    await payOnStripe(page, stripeCards.visa);

    await page.waitForURL(/\/checkout\/success/, { timeout: 60_000 });
    await expect(page.getByRole("heading", { name: "شكراً لك! تمّ الدفع بنجاح" })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText(course!.title).first()).toBeVisible();

    const intent = await waitFor(() => intentOf(session.payment_intent_id), (row) => row.status === "succeeded", { what: "payment succeeded" });
    expect(intent.order_id).toBe(session.order_id);
    const access = await waitFor(() => accessFor(session.order_id), (rows) => rows.some((row) => row.status === "active"), {
      what: "entitlement from the paid order",
    });
    expect(access.filter((row) => row.product_id.toLowerCase() === course!.product_id.toLowerCase())).toHaveLength(1);

    await page.goto("/students/access");
    await expect(page.getByText(course!.title).first()).toBeVisible({ timeout: 30_000 });

    // The invoice email is mirrored into the bell (customer_notices.INVOICE_PAID).
    const bell = await waitFor(
      async () => (await json<{ items: Notice[] }>(await customer.get("/api/v1/me/notifications", { params: { limit: 50 } }))).items,
      (items) => items.some((row) => row.kind === "invoice_paid" && row.data?.order_id?.toLowerCase() === session.order_id.toLowerCase()),
      { timeout: 90_000, what: "invoice_paid notification" },
    );
    expect(bell.filter((row) => row.kind === "invoice_paid" && row.data?.order_id?.toLowerCase() === session.order_id.toLowerCase())).toHaveLength(1);
  });

  test("a declined card opens nothing, and a retry in the same session succeeds", async ({ page, context, baseURL }) => {
    await signInCustomer(context, baseURL!);
    const session = await startCheckout(baseURL!);
    opened.push(session.order_id);

    await page.goto(session.checkout_url);
    await payOnStripe(page, stripeCards.declined);
    // Stripe keeps the buyer on its page with an inline decline message.
    const form = stripeForm(page);
    await expect(form.getByText(/declined/i).or(page.getByText(/declined/i)).first()).toBeVisible({ timeout: 30_000 });
    expect(page.url()).toContain("checkout.stripe.com");

    expect((await intentOf(session.payment_intent_id)).status).not.toBe("succeeded");
    expect(await accessFor(session.order_id)).toHaveLength(0);
    // Every decline Stripe reports is recorded, even while the checkout stays open.
    await waitFor(
      async () => (await json<{ items: { order_id: string; failure_code: string | null }[] }>(
        await customer.get("/api/v1/payments/failures", { params: { limit: 20 } }),
      )).items,
      (items) => items.some((row) => row.order_id.toLowerCase() === session.order_id.toLowerCase()),
      { what: "payment failure row for the declined card" },
    );

    // The same session is still payable: the buyer fixes the card and pays.
    await form.locator("#payment-numberInput").fill(stripeCards.visa);
    await submitStripe(page);
    await page.waitForURL(/\/checkout\/success/, { timeout: 60_000 });
    await waitFor(() => accessFor(session.order_id), (rows) => rows.some((row) => row.status === "active"), {
      what: "entitlement after the retry",
    });
  });

  test("an expired checkout session leaves the order unpaid with no access", async ({ baseURL }) => {
    const session = await startCheckout(baseURL!);
    opened.push(session.order_id);
    const before = await intentOf(session.payment_intent_id);
    expect(before.provider_session_id).toMatch(/^cs_test_/);

    stripeCli("post", `/v1/checkout/sessions/${before.provider_session_id}/expire`);

    const after = await waitFor(
      () => intentOf(session.payment_intent_id),
      (row) => ["cancelled", "failed", "expired"].includes(row.status),
      { what: "intent closed after checkout.session.expired" },
    );
    expect(after.status).not.toBe("succeeded");
    expect(await accessFor(session.order_id)).toHaveLength(0);
  });

  test("a checkout stuck pending after a missed expiry webhook is closed by the stale-payment sweep", async ({ baseURL }) => {
    const session = await expiredCheckout(baseURL!);

    triggerLocalSchedule(STALE_SWEEP_SCHEDULE);

    const after = await waitFor(
      () => intentOf(session.payment_intent_id),
      (row) => row.status === "cancelled",
      { timeout: 90_000, what: "stale sweep cancels the expired checkout" },
    );
    expect(after.status).toBe("cancelled");
    expect(await accessFor(session.order_id)).toHaveLength(0);
  });

  test("the buyer's reconcile on a finished workflow re-checks Stripe instead of doing nothing", async ({ baseURL }) => {
    const session = await expiredCheckout(baseURL!);

    const response = await customer.post(`/api/v1/payments/intents/${session.payment_intent_id}/reconcile`);
    expect(response.status()).toBe(202);

    await waitFor(
      () => intentOf(session.payment_intent_id),
      (row) => row.status === "cancelled",
      { what: "reconcile restarts the finished workflow and cancels the expired checkout" },
    );
    expect(await accessFor(session.order_id)).toHaveLength(0);
  });

  test("a replayed checkout.session.completed webhook does not open the course twice", async ({ page, context, baseURL }) => {
    await signInCustomer(context, baseURL!);
    const session = await startCheckout(baseURL!);
    opened.push(session.order_id);
    await page.goto(session.checkout_url);
    await payOnStripe(page, stripeCards.visa);
    await page.waitForURL(/\/checkout\/success/, { timeout: 60_000 });
    await waitFor(() => accessFor(session.order_id), (rows) => rows.some((row) => row.status === "active"), { what: "first fulfilment" });

    const sessionId = (await intentOf(session.payment_intent_id)).provider_session_id!;
    const events = JSON.parse(stripeCli("events", "list", "--type", "checkout.session.completed", "--limit", "20")) as {
      data: { id: string; data: { object: { id: string } } }[];
    };
    const event = events.data.find((row) => row.data.object.id === sessionId);
    expect(event, "the completed event of this session").toBeTruthy();
    stripeCli("events", "resend", event!.id);

    // Give the replay time to arrive and be handled, then check nothing doubled.
    await page.waitForTimeout(8_000);
    const access = await accessFor(session.order_id);
    expect(access.filter((row) => row.status === "active")).toHaveLength(1);
    expect((await intentOf(session.payment_intent_id)).status).toBe("succeeded");
  });

  test("the success page waits on an unpaid order, then reports it failed when the session ends", async ({ page, context, baseURL }) => {
    await signInCustomer(context, baseURL!);
    const session = await startCheckout(baseURL!);
    opened.push(session.order_id);
    // The buyer lands on the return URL without paying (e.g. edited the URL or pressed back on Stripe).
    await page.goto(`/checkout/success?order_id=${session.order_id}&payment_intent_id=${session.payment_intent_id}`);
    await expect(page.getByRole("heading", { name: "نؤكد عملية الدفع…" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "شكراً لك! تمّ الدفع بنجاح" })).toHaveCount(0);

    // Stripe ends the session unpaid; the page, still polling, must say so and offer the cart.
    stripeCli("post", `/v1/checkout/sessions/${(await intentOf(session.payment_intent_id)).provider_session_id}/expire`);
    await expect(page.getByText("لم تكتمل عملية الدفع")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("link", { name: "العودة إلى السلة" })).toBeVisible();
    expect(await accessFor(session.order_id)).toHaveLength(0);
  });
});
