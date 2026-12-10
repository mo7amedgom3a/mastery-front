import { randomUUID } from "node:crypto";

import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import { adminApi, customerApi, json, localSql, payOnStripe, qa, waitFor } from "./support";

/*
 * Launch item 1.4: every kind of product the storefront sells, bought for real through Stripe (test
 * mode), grants the right access.
 * - a package and a bundle: the product itself plus every program inside it (b2c.package_items /
 *   b2c.bundle_items), each with its own active entitlement on the same order;
 * - a mixed cart (two kinds of product in one order) paid in one Stripe session;
 * - the AI learning-path offer: the path fills the cart with what the student does not own yet and
 *   hands back its personal coupon; checkout applies it and grants every path course;
 * - a free enrollment: a zero-priced product gives access with no payment at all.
 *
 * Needs the local stack and the developer's own `stripe listen`. Every access a test opens is revoked
 * afterwards (and the offer coupon's use is given back) so the next run can buy the same products.
 */

type Entitlement = { entitlement_id: string; source_id: string | null; status: string; product_id: string };
type Session = { order_id: string; payment_intent_id: string; checkout_url: string; amount_minor: number };
type Option = { product_id: string; product_type: string };
type Intent = { status: string };

let admin: APIRequestContext;
let customer: APIRequestContext;
const opened: string[] = [];

/**
 * A published product of this type with a current global USD price (≥ $1, or $0 when free) that the QA
 * customer has no live access to, cheapest first. Read from the DB: every `/checkout/*` call (quotes
 * included) shares the API's "sensitive" budget of 10 a minute and 100 an hour per customer, and the
 * admin grant options only list the first 50 products by title.
 */
function pick(productType: string, { free = false } = {}): Option | null {
  const email = qa().customer.replace(/'/g, "''");
  const row = localSql(
    `SELECT TOP 1 p.product_id FROM b2c.products p JOIN b2c.prices pr ON pr.product_id = p.product_id
      WHERE p.status = N'published' AND p.product_type = N'${productType}' AND pr.currency_code = N'USD'
        AND pr.country_code IS NULL AND pr.valid_from <= SYSUTCDATETIME()
        AND (pr.valid_to IS NULL OR pr.valid_to > SYSUTCDATETIME())
        AND ${free ? "pr.amount = 0" : "pr.amount >= 1"}
        AND NOT EXISTS (
          SELECT 1 FROM b2c.entitlements e JOIN b2c.customers c ON c.customer_id = e.customer_id
          WHERE c.email = N'${email}' AND e.product_id = p.product_id AND e.status IN (N'active', N'suspended'))
      GROUP BY p.product_id ORDER BY MIN(pr.amount);`,
  ).trim();
  return row ? { product_id: row.toLowerCase(), product_type: productType } : null;
}

type Cart = { lines: { cart_item_id: string; product_id: string }[]; subtotal_amount_minor: number };
const cartOf = async () => json<Cart>(await customer.get("/api/v1/cart"));

function membersOf(table: "package_items" | "bundle_items", productId: string): string[] {
  const parent = table === "package_items" ? "package_product_id" : "bundle_product_id";
  return localSql(`SELECT member_product_id FROM b2c.${table} WHERE ${parent} = '${productId}';`)
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => id.toLowerCase());
}

async function accessFor(orderId: string): Promise<Entitlement[]> {
  const page = await json<{ items: Entitlement[] }>(await customer.get("/api/v1/me/entitlements", { params: { limit: 100 } }));
  return page.items.filter((row) => row.source_id?.toLowerCase() === orderId.toLowerCase());
}

const intentOf = async (id: string) => json<Intent>(await customer.get(`/api/v1/payments/intents/${id}`));

async function clearCart(): Promise<void> {
  for (const line of (await cartOf()).lines) await customer.delete(`/api/v1/cart/items/${line.cart_item_id}`);
}

async function checkout(baseURL: string, data: Record<string, unknown> = {}): Promise<Session> {
  const session = await json<Session>(
    await customer.post("/api/v1/checkout/sessions", {
      data: { provider: "stripe", success_url: `${baseURL}/checkout/success`, cancel_url: `${baseURL}/checkout/cancelled`, ...data },
      headers: { "Idempotency-Key": randomUUID() },
    }),
  );
  opened.push(session.order_id);
  return session;
}

/** Pays the session with the test card and waits for the order's access to be granted. */
async function payAndWait(page: Page, session: Session, expected: string[]): Promise<Entitlement[]> {
  await page.goto(session.checkout_url);
  await payOnStripe(page);
  await page.waitForURL(/\/checkout\/success/, { timeout: 60_000 });
  await waitFor(() => intentOf(session.payment_intent_id), (row) => row.status === "succeeded", { timeout: 90_000, what: "payment succeeded" });
  return waitFor(
    () => accessFor(session.order_id),
    (rows) => expected.every((id) => rows.some((row) => row.product_id.toLowerCase() === id && row.status === "active")),
    { timeout: 90_000, what: `access to ${expected.length} product(s)` },
  );
}

test.describe.serial("buying each kind of product", () => {
  test.setTimeout(240_000);

  test.beforeAll(async () => {
    admin = await adminApi();
    customer = await customerApi();
    await clearCart();
  });

  test.afterEach(async () => {
    while (opened.length) {
      const orderId = opened.pop()!;
      for (const row of await accessFor(orderId)) {
        if (row.status !== "revoked") {
          await admin.post(`/api/v1/admin/entitlements/${row.entitlement_id}/revoke`, { data: { reason: "e2e: product purchase cleanup" } });
        }
      }
    }
    await clearCart();
  });

  test.afterAll(async () => {
    await admin?.dispose();
    await customer?.dispose();
  });

  for (const kind of [
    { type: "package", table: "package_items" as const },
    { type: "bundle", table: "bundle_items" as const },
  ]) {
    test(`a ${kind.type} opens the ${kind.type} and every program inside it`, async ({ page, baseURL }) => {
      const product = pick(kind.type);
      test.skip(!product, `no paid ${kind.type} left that the QA customer does not own`);
      const members = membersOf(kind.table, product!.product_id);
      expect(members.length, `${kind.type} has programs`).toBeGreaterThan(0);

      const session = await checkout(baseURL!, { product_id: product!.product_id });
      const access = await payAndWait(page, session, [product!.product_id.toLowerCase(), ...members]);

      // One entitlement per product, all on this order: the container card and each program.
      const granted = new Set(access.map((row) => row.product_id.toLowerCase()));
      for (const id of [product!.product_id.toLowerCase(), ...members]) expect(granted.has(id), `access to ${id}`).toBe(true);
    });
  }

  test("a mixed cart (a course and a diploma) is one order, one payment, both opened", async ({ page, baseURL }) => {
    const course = pick("course");
    const diploma = pick("diploma");
    test.skip(!course || !diploma, "needs a paid course and a paid diploma the QA customer does not own");
    for (const item of [course!, diploma!]) {
      const added = await customer.post("/api/v1/cart/items", { data: { product_id: item.product_id } });
      expect(added.status(), `add ${item.product_type} to the cart`).toBe(201);
    }
    const cart = await cartOf();
    expect(cart.lines.map((row) => row.product_id.toLowerCase()).sort()).toEqual(
      [course!.product_id, diploma!.product_id].map((id) => id.toLowerCase()).sort(),
    );
    const session = await checkout(baseURL!);
    expect(session.amount_minor, "one payment for the whole cart").toBe(cart.subtotal_amount_minor);
    await payAndWait(page, session, [course!.product_id.toLowerCase(), diploma!.product_id.toLowerCase()]);
    // The cart is spent once the order is paid.
    await waitFor(async () => (await cartOf()).lines, (lines) => lines.length === 0, {
      what: "cart emptied after the paid order",
    });
  });

  test("the AI learning-path offer fills the cart, its coupon discounts it, and every path course opens", async ({ page, baseURL }) => {
    const home = await json<{ current: { path_id: string; status: string } | null }>(await customer.get("/api/v1/me/learning-paths"));
    const pathId = home.current?.status === "active" ? home.current.path_id : undefined;
    test.skip(!pathId, "the QA customer has no active learning path");

    const filled = await json<{ added: string[]; coupon_code: string | null; skipped: { product_id: string; reason: string }[] }>(
      await customer.post(`/api/v1/me/learning-paths/${pathId}/cart`, { data: {} }),
    );
    test.skip(!filled.added.length, `nothing left to buy on the path (skipped: ${JSON.stringify(filled.skipped)})`);
    expect(filled.coupon_code, "the path's personal coupon").toBeTruthy();
    const added = filled.added.map((id) => id.toLowerCase());

    const listPrice = (await cartOf()).subtotal_amount_minor;
    const session = await checkout(baseURL!, { coupon_code: filled.coupon_code });
    expect(session.amount_minor, "the offer coupon lowers the total").toBeLessThan(listPrice);

    try {
      await payAndWait(page, session, added);
    } finally {
      // Give the coupon's use back so the offer can be bought again next run.
      localSql(`DELETE FROM b2c.promotion_redemptions WHERE order_id = '${session.order_id}';`);
    }
  });

  test("a free product enrolls without any payment and opens at once", async () => {
    const free = pick("course", { free: true });
    test.skip(!free, "no free product the QA customer does not own");

    const enrolled = await json<{ order_id: string; status: string; amount_minor: number; already_owned: boolean; provider: string | null }>(
      await customer.post("/api/v1/checkout/free-enrollments", {
        data: { product_id: free!.product_id },
        headers: { "Idempotency-Key": randomUUID() },
      }),
    );
    opened.push(enrolled.order_id);
    expect(enrolled.amount_minor).toBe(0);
    expect(enrolled.already_owned).toBe(false);
    await waitFor(
      () => accessFor(enrolled.order_id),
      (rows) => rows.some((row) => row.product_id.toLowerCase() === free!.product_id.toLowerCase() && row.status === "active"),
      { what: "free access granted" },
    );

    // A paid product can't go through the free path.
    const paid = pick("course");
    if (paid) {
      const refused = await customer.post("/api/v1/checkout/free-enrollments", {
        data: { product_id: paid.product_id },
        headers: { "Idempotency-Key": randomUUID() },
      });
      expect(refused.ok(), "free enrollment refuses a paid product").toBe(false);
    }
  });
});
