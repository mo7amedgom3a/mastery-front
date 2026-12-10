import { randomUUID } from "node:crypto";

import { expect, test, type APIRequestContext } from "@playwright/test";

import {
  adminApi,
  customerApi,
  json,
  payOnTamara,
  qa,
  signInCustomer,
  TAMARA_DECLINE_PHONE,
  tamaraApprovePhone,
  waitFor,
} from "./support";

/*
 * Launch item 1.1: paying a course in instalments with Tamara (sandbox), end to end.
 * The QA customer starts a Tamara checkout, goes through Tamara's sandbox pages (OTP printed on the
 * page, UAE ID check, plan, Checkout.com test card + 3DS) and comes back paid. Also: Tamara's decline
 * number ends with no access, and a simulated "approved" notification cannot fake a payment, because
 * the backend re-reads the order from Tamara.
 *
 * Sandbox limits: AED 100–2,000, so the course must cost about $28–$544. Needs the local stack and
 * the backend's Tamara sandbox settings (payments/TAMARA.md).
 */

type Intent = { status: string; order_id: string; currency_code: string; failure_code: string | null };
type Entitlement = { entitlement_id: string; source_id: string; status: string };
type Session = { order_id: string; payment_intent_id: string; checkout_url: string; currency_code: string };

let admin: APIRequestContext;
let customer: APIRequestContext;
let course: { product_id: string; title: string } | null = null;
const opened: string[] = [];

async function pickCourse() {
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
    const { total_amount_minor: total } = (await quote.json()) as { total_amount_minor: number };
    if (total >= 3_000 && total <= 50_000) return { product_id: option.product_id, title: option.title! };
  }
  return null;
}

async function startTamara(baseURL: string, phone: string): Promise<Session> {
  return json<Session>(
    await customer.post("/api/v1/checkout/sessions", {
      data: {
        product_id: course!.product_id,
        provider: "tamara",
        phone_number: phone,
        success_url: `${baseURL}/checkout/success`,
        cancel_url: `${baseURL}/checkout/cancelled`,
        failure_url: `${baseURL}/checkout/failed`,
      },
      headers: { "Idempotency-Key": randomUUID() },
    }),
  );
}

const intentOf = async (id: string) => json<Intent>(await customer.get(`/api/v1/payments/intents/${id}`));

async function accessFor(orderId: string): Promise<Entitlement[]> {
  const page = await json<{ items: Entitlement[] }>(await customer.get("/api/v1/me/entitlements", { params: { limit: 100 } }));
  return page.items.filter((row) => row.source_id === orderId);
}

test.describe.serial("buying a course with Tamara", () => {
  test.setTimeout(240_000);

  test.beforeAll(async () => {
    admin = await adminApi();
    customer = await customerApi();
    course = await pickCourse();
  });

  test.beforeEach(() => {
    test.skip(!course, "no course in Tamara's sandbox range that the QA customer does not own");
  });

  test.afterEach(async () => {
    while (opened.length) {
      const orderId = opened.pop()!;
      for (const row of await accessFor(orderId)) {
        if (row.status !== "revoked") {
          await admin.post(`/api/v1/admin/entitlements/${row.entitlement_id}/revoke`, { data: { reason: "e2e: tamara cleanup" } });
        }
      }
    }
  });

  test.afterAll(async () => {
    await admin?.dispose();
    await customer?.dispose();
  });

  test("an approved instalment plan opens the course, charged in AED", async ({ page, context, baseURL }) => {
    await signInCustomer(context, baseURL!);
    const session = await startTamara(baseURL!, tamaraApprovePhone());
    opened.push(session.order_id);
    expect(session.currency_code).toBe("AED");
    expect(session.checkout_url).toContain("tamara.co");

    await page.goto(session.checkout_url);
    await payOnTamara(page);

    await page.waitForURL(/\/checkout\/success/, { timeout: 90_000 });
    await expect(page.getByRole("heading", { name: "شكراً لك! تمّ الدفع بنجاح" })).toBeVisible({ timeout: 90_000 });
    const intent = await waitFor(() => intentOf(session.payment_intent_id), (row) => row.status === "succeeded", {
      timeout: 90_000,
      what: "Tamara payment succeeded",
    });
    expect(intent.currency_code).toBe("AED");
    await waitFor(() => accessFor(session.order_id), (rows) => rows.some((row) => row.status === "active"), {
      what: "entitlement from the Tamara order",
    });
    await page.goto("/students/access");
    await expect(page.getByText(course!.title).first()).toBeVisible({ timeout: 30_000 });
  });

  test("Tamara declining the buyer opens nothing and records a declined payment", async ({ page, context, baseURL }) => {
    await signInCustomer(context, baseURL!);
    const session = await startTamara(baseURL!, TAMARA_DECLINE_PHONE);
    opened.push(session.order_id);

    await page.goto(session.checkout_url);
    await payOnTamara(page);

    const intent = await waitFor(
      () => intentOf(session.payment_intent_id),
      (row) => ["failed", "cancelled"].includes(row.status),
      { timeout: 120_000, what: "Tamara decline recorded" },
    );
    expect(intent.status).toBe("failed");
    expect(intent.failure_code).toBe("tamara_declined");
    expect(await accessFor(session.order_id)).toHaveLength(0);

    await page.goto(`/checkout/success?order_id=${session.order_id}&payment_intent_id=${session.payment_intent_id}`);
    await expect(page.getByText("لم توافق تمارا على هذه العملية", { exact: false })).toBeVisible({ timeout: 30_000 });
  });

  test("a simulated 'approved' notification cannot fake a payment", async ({ baseURL }) => {
    const session = await startTamara(baseURL!, tamaraApprovePhone());
    opened.push(session.order_id);
    // Nobody went through Tamara: the notification claims approval, the backend asks Tamara and finds none.
    await json(
      await customer.post("/api/v1/payments/tamara/simulate-webhook", {
        data: { payment_intent_id: session.payment_intent_id, event_type: "order_approved" },
      }),
    );
    await new Promise((resolve) => setTimeout(resolve, 8_000));
    expect((await intentOf(session.payment_intent_id)).status).not.toBe("succeeded");
    expect(await accessFor(session.order_id)).toHaveLength(0);
  });
});
