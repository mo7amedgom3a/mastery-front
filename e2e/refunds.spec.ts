import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import {
  adminApi,
  customerApi,
  json,
  localSql,
  orderAccess,
  payStripeSession,
  pickUnownedProduct,
  signInCustomer,
  startStripeCheckout,
  waitFor,
  type StripeCheckoutSession,
} from "./support";

/*
 * Launch item 1.5: refunds end to end on a real Stripe (test mode) payment.
 * - The student asks for a refund on /students/orders/[id]; an admin approves; Stripe refunds at once:
 *   the case and the order are refunded, the course access is revoked, an LMS revoke is queued, and
 *   the bell says so.
 * - An admin rejects: access stays, the student sees the team's reason.
 * - A partial refund leaves the order partially refunded and the access open.
 * - Stripe fails the refund after first accepting it (test card 4000 0000 0000 5126): the case ends
 *   failed and the access the refund took is given back (with an LMS re-enroll queued).
 *
 * Needs the local stack and the developer's own `stripe listen` (refund.* webhooks). Each test buys
 * its own course; anything still open afterwards is revoked so the next run can buy it again.
 */

type Case = { case_id: string; order_id: string; order_item_id: string; status: string; decision_reason: string | null; approved_minor: number | null };
type Preview = { eligible: boolean; remaining_minor: number; reasons: string[]; currency_code: string };
type Notice = { kind: string; data: { case_id?: string; status?: string; decision_reason?: string | null } | null };
type Order = { order_id: string; status: string; lines: { order_item_id: string; product_id: string }[] };

// Charge succeeds; the refund is accepted, then fails asynchronously (refund.failed).
const REFUND_FAILS_CARD = "4000 0000 0000 5126";

let admin: APIRequestContext;
let customer: APIRequestContext;
const opened: string[] = [];

async function buyCourse(page: Page, baseURL: string, card?: string): Promise<{ session: StripeCheckoutSession; productId: string; itemId: string }> {
  const course = pickUnownedProduct("course", { refundable: true });
  test.skip(!course, "no paid, refundable course left that the QA customer does not own");
  const session = await startStripeCheckout(customer, baseURL, { product_id: course!.product_id });
  opened.push(session.order_id);
  await payStripeSession(page, customer, session, [course!.product_id], card);
  const order = await orderOf(session.order_id);
  return { session, productId: course!.product_id, itemId: order.lines[0].order_item_id };
}

const orderOf = async (orderId: string) => json<Order>(await customer.get(`/api/v1/orders/${orderId}`));
const preview = async (orderId: string, itemId: string) =>
  json<Preview>(await customer.get(`/api/v1/refund-cases/orders/${orderId}/items/${itemId}/preview`));

async function caseFor(orderId: string): Promise<Case | undefined> {
  const cases = await json<Case[]>(await customer.get("/api/v1/refund-cases/me"));
  return cases.find((row) => row.order_id.toLowerCase() === orderId.toLowerCase());
}

async function requestRefund(orderId: string, itemId: string, amount: number): Promise<string> {
  const created = await json<{ case_id: string; status: string }>(
    await customer.post(`/api/v1/refund-cases/orders/${orderId}/requests`, {
      data: { order_item_id: itemId, amount_minor: amount, reason: "e2e: the course is not what I needed" },
    }),
  );
  expect(created.status).toBe("requested");
  return created.case_id;
}

async function approve(caseId: string, amount?: number): Promise<{ status: string }> {
  return json<{ status: string }>(
    await admin.post(`/api/v1/admin/refund-cases/${caseId}/approve`, {
      data: { reason: "e2e: approved by the launch suite", ...(amount ? { amount_minor: amount } : {}) },
    }),
  );
}

async function bell(caseId: string, status: string): Promise<Notice> {
  const items = await waitFor(
    async () => (await json<{ items: Notice[] }>(await customer.get("/api/v1/me/notifications", { params: { limit: 50 } }))).items,
    (rows) => rows.some((row) => row.kind === "refund_status" && row.data?.case_id === caseId && row.data?.status === status),
    { timeout: 60_000, what: `refund_status ${status} notification` },
  );
  return items.find((row) => row.kind === "refund_status" && row.data?.case_id === caseId && row.data?.status === status)!;
}

/** LMS operations queued for a refund case (`refund:<case>` revoke, `refund-failed:<case>` re-enroll). */
function lmsOperations(caseId: string): string[] {
  return localSql(
    `SELECT operation + ':' + operation_key FROM b2c.fulfillments WHERE operation_key IN (N'refund:${caseId}', N'refund-failed:${caseId}');`,
  )
    .split(/\s+/)
    .filter(Boolean);
}

test.describe.serial("refunds", () => {
  test.setTimeout(240_000);

  test.beforeAll(async () => {
    admin = await adminApi();
    customer = await customerApi();
  });

  test.afterEach(async () => {
    while (opened.length) {
      const orderId = opened.pop()!;
      for (const row of await orderAccess(customer, orderId)) {
        if (row.status === "active") {
          await admin.post(`/api/v1/admin/entitlements/${row.entitlement_id}/revoke`, { data: { reason: "e2e: refund cleanup" } });
        }
      }
    }
  });

  test.afterAll(async () => {
    await admin?.dispose();
    await customer?.dispose();
  });

  test("a student's refund request, approved by an admin, refunds the payment and closes the course", async ({ page, context, baseURL }) => {
    const { session, productId, itemId } = await buyCourse(page, baseURL!);
    const before = await preview(session.order_id, itemId);
    expect(before.eligible, `eligible: ${before.reasons.join(", ")}`).toBe(true);
    expect(before.remaining_minor).toBe(session.amount_minor);

    // The student asks from the order page.
    await signInCustomer(context, baseURL!);
    await page.goto(`/students/orders/${session.order_id}`);
    const section = page.locator("section[aria-labelledby='refund-title']");
    await section.getByRole("button", { name: "طلب استرداد" }).click();
    await section.getByLabel("سبب الطلب").fill("e2e: the course is not what I needed");
    await section.getByRole("button", { name: "إرسال للمراجعة" }).click();
    await expect(section.getByText("قيد المراجعة", { exact: true })).toBeVisible({ timeout: 30_000 });
    const requested = await waitFor(() => caseFor(session.order_id), (row) => row?.status === "requested", { what: "case requested" });
    const caseId = requested!.case_id;
    await bell(caseId, "requested");
    // One open request per item.
    expect((await preview(session.order_id, itemId)).reasons).toContain("open_request_exists");

    // An admin approves; Stripe refunds the test card at once.
    expect((await approve(caseId)).status).toBe("succeeded");
    await waitFor(() => caseFor(session.order_id), (row) => row?.status === "succeeded", { what: "case succeeded" });
    expect((await orderOf(session.order_id)).status).toBe("refunded");
    const access = await orderAccess(customer, session.order_id);
    expect(access.filter((row) => row.product_id.toLowerCase() === productId).every((row) => row.status === "revoked")).toBe(true);
    expect(lmsOperations(caseId)).toContain(`revoke:refund:${caseId}`);
    await bell(caseId, "succeeded");

    await page.reload();
    await expect(section.getByText("تم الاسترداد", { exact: true })).toBeVisible({ timeout: 30_000 });
    // Nothing left to refund.
    expect((await preview(session.order_id, itemId)).eligible).toBe(false);
  });

  test("a rejected request keeps the access and tells the student why", async ({ page, context, baseURL }) => {
    const { session, productId, itemId } = await buyCourse(page, baseURL!);
    const caseId = await requestRefund(session.order_id, itemId, session.amount_minor);

    const reason = "e2e: outside the refund policy for this course";
    const rejected = await json<{ status: string }>(await admin.post(`/api/v1/admin/refund-cases/${caseId}/reject`, { data: { reason } }));
    expect(rejected.status).toBe("rejected");
    // A second decision is refused.
    expect((await admin.post(`/api/v1/admin/refund-cases/${caseId}/approve`, { data: { reason: "e2e: too late" } })).status()).toBe(409);

    const row = await caseFor(session.order_id);
    expect(row?.status).toBe("rejected");
    expect(row?.decision_reason).toBe(reason);
    expect((await bell(caseId, "rejected")).data?.decision_reason).toBe(reason);
    const access = await orderAccess(customer, session.order_id);
    expect(access.some((entry) => entry.product_id.toLowerCase() === productId && entry.status === "active")).toBe(true);
    expect((await orderOf(session.order_id)).status).toBe("paid");

    await signInCustomer(context, baseURL!);
    await page.goto(`/students/orders/${session.order_id}`);
    const section = page.locator("section[aria-labelledby='refund-title']");
    await expect(section.getByText("مرفوض", { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(section.getByText(reason)).toBeVisible();
  });

  test("a partial refund leaves the order partially refunded and the course open", async ({ page, baseURL }) => {
    const { session, productId, itemId } = await buyCourse(page, baseURL!);
    const half = Math.floor(session.amount_minor / 2);
    const caseId = await requestRefund(session.order_id, itemId, half);

    expect((await approve(caseId)).status).toBe("succeeded");
    expect((await orderOf(session.order_id)).status).toBe("partially_refunded");
    const access = await orderAccess(customer, session.order_id);
    expect(access.some((row) => row.product_id.toLowerCase() === productId && row.status === "active")).toBe(true);
    expect(lmsOperations(caseId)).toHaveLength(0);
    // The rest stays refundable.
    expect((await preview(session.order_id, itemId)).remaining_minor).toBe(session.amount_minor - half);
  });

  test("a refund Stripe fails after accepting it gives the access back", async ({ page, baseURL }) => {
    // Stripe's test card fails the refund about two minutes after accepting it.
    test.setTimeout(420_000);
    const { session, productId, itemId } = await buyCourse(page, baseURL!, REFUND_FAILS_CARD);
    const caseId = await requestRefund(session.order_id, itemId, session.amount_minor);

    // Accepted first: the access is taken away as for any refund…
    expect((await approve(caseId)).status).toBe("succeeded");
    // …then refund.failed arrives through the webhook and the case is settled as failed.
    await waitFor(() => caseFor(session.order_id), (row) => row?.status === "failed", { timeout: 240_000, interval: 3_000, what: "case failed after refund.failed" });
    const access = await waitFor(
      () => orderAccess(customer, session.order_id),
      (rows) => rows.some((row) => row.product_id.toLowerCase() === productId && row.status === "active"),
      { what: "access restored" },
    );
    expect(access.length).toBeGreaterThan(0);
    expect((await orderOf(session.order_id)).status).toBe("paid");
    expect(lmsOperations(caseId)).toEqual(expect.arrayContaining([`revoke:refund:${caseId}`, `enroll:refund-failed:${caseId}`]));
    await bell(caseId, "failed");
  });
});
