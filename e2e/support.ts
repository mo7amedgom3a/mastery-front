import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";

import { expect, request as playwrightRequest, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";

export const API_URL = process.env.E2E_API_URL ?? "http://localhost:8000";

export function qa() {
  const key = process.env.QA_LOGIN_KEY;
  const admin = process.env.QA_ADMIN_EMAIL;
  const customer = process.env.QA_CUSTOMER_EMAIL;
  if (!key || !admin || !customer) {
    throw new Error("Set QA_LOGIN_KEY, QA_ADMIN_EMAIL and QA_CUSTOMER_EMAIL to run the e2e tests");
  }
  return { key, admin, customer };
}

const fingerprint = { "X-Client-Fingerprint": `e2e-${randomUUID()}` };

async function json<T>(response: Awaited<ReturnType<APIRequestContext["get"]>>): Promise<T> {
  expect(response.ok(), `${response.url()} → ${response.status()} ${await response.text()}`).toBeTruthy();
  return (await response.json()) as T;
}

/** A backend client signed in as the QA admin (bearer token). */
export async function adminApi(): Promise<APIRequestContext> {
  const anon = await playwrightRequest.newContext({ baseURL: API_URL, extraHTTPHeaders: fingerprint });
  const login = await json<{ tokens: { access_token: string } }>(
    await anon.post("/api/v1/admin/auth/qa/login", { data: { email: qa().admin, key: qa().key } }),
  );
  await anon.dispose();
  return playwrightRequest.newContext({
    baseURL: API_URL,
    extraHTTPHeaders: { ...fingerprint, Authorization: `Bearer ${login.tokens.access_token}` },
  });
}

/** The QA consultation expert's email, when the suite is configured with one. */
export function qaExpertEmail(): string | null {
  return process.env.QA_EXPERT_EMAIL ?? null;
}

/** Signs the browser in as the QA customer (or another QA email): the storefront reads these cookies. */
export async function signInCustomer(
  context: BrowserContext,
  baseURL: string,
  email: string = qa().customer,
): Promise<void> {
  const anon = await playwrightRequest.newContext({ baseURL: API_URL, extraHTTPHeaders: fingerprint });
  const login = await json<{ tokens: { access_token: string; refresh_token: string } }>(
    await anon.post("/api/v1/auth/qa/login", { data: { email, key: qa().key } }),
  );
  await anon.dispose();
  const url = new URL(baseURL);
  await context.addCookies([
    { name: "b2c_access_token", value: login.tokens.access_token, domain: url.hostname, path: "/", httpOnly: true, sameSite: "Lax" },
    { name: "b2c_session", value: "1", domain: url.hostname, path: "/", sameSite: "Lax" },
    { name: "b2c_refresh_token", value: login.tokens.refresh_token, domain: url.hostname, path: "/api/auth", httpOnly: true, sameSite: "Strict" },
  ]);
}

export { json };

/** A backend client signed in as the QA customer (bearer token). */
export async function customerApi(): Promise<APIRequestContext> {
  const anon = await playwrightRequest.newContext({ baseURL: API_URL, extraHTTPHeaders: fingerprint });
  const login = await json<{ tokens: { access_token: string } }>(
    await anon.post("/api/v1/auth/qa/login", { data: { email: qa().customer, key: qa().key } }),
  );
  await anon.dispose();
  return playwrightRequest.newContext({
    baseURL: API_URL,
    extraHTTPHeaders: { ...fingerprint, Authorization: `Bearer ${login.tokens.access_token}` },
  });
}

/** A backend client signed in as the QA consultation expert (bearer token). */
export async function expertApi(): Promise<APIRequestContext> {
  const email = qaExpertEmail();
  if (!email) throw new Error("Set QA_EXPERT_EMAIL to run the expert e2e tests");
  const anon = await playwrightRequest.newContext({ baseURL: API_URL, extraHTTPHeaders: fingerprint });
  const login = await json<{ tokens: { access_token: string } }>(
    await anon.post("/api/v1/auth/qa/login", { data: { email, key: qa().key } }),
  );
  await anon.dispose();
  return playwrightRequest.newContext({
    baseURL: API_URL,
    extraHTTPHeaders: { ...fingerprint, Authorization: `Bearer ${login.tokens.access_token}` },
  });
}

/**
 * Runs SQL on the local dev database (docker `mssql_db`, or `postgres_db` with E2E_DB_ENGINE=postgres) for states the API cannot
 * reach, such as an expiry in the past. Refuses unless the suite targets a local API.
 */
export function localSql(statement: string): string {
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(API_URL)) throw new Error("localSql runs only against a local stack");
  // The local stack runs on PostgreSQL; statements must then be valid there too.
  if (process.env.E2E_DB_ENGINE === "postgres") {
    return execFileSync(
      "docker",
      ["exec", "postgres_db", "psql", "-U", "postgres", "-d", process.env.E2E_DB_NAME ?? "mastery_b2c_dev", "-v", "ON_ERROR_STOP=1", "-qAtc", toPostgres(statement)],
      { encoding: "utf-8" },
    ).trim();
  }
  // The sa password stays inside the container (its own SA_PASSWORD env); the statement is passed as $1.
  const sqlcmd =
    '/opt/mssql-tools18/bin/sqlcmd -C -I -b -h -1 -W -S localhost -U sa -P "$SA_PASSWORD" -d "$2" -Q "SET NOCOUNT ON; $1"';
  return execFileSync(
    "docker",
    ["exec", "mssql_db", "sh", "-c", sqlcmd, "sqlcmd", statement, process.env.E2E_DB_NAME ?? "mastery_b2c_dev"],
    { encoding: "utf-8" },
  ).trim();
}

/** The two pieces of T-SQL the payment specs use, in PostgreSQL's words. */
function toPostgres(statement: string): string {
  const sql = statement.trim().replaceAll("SYSUTCDATETIME()", "(now() AT TIME ZONE 'UTC')");
  const top = /^SELECT TOP (\d+) /.exec(sql);
  return top ? `${sql.replace(top[0], "SELECT ").replace(/;\s*$/, "")} LIMIT ${top[1]};` : sql;
}

/**
 * Fires a Temporal schedule now (local stack only), e.g. the stale-payment sweep, instead of
 * waiting for its interval. Runs inside the `unified_worker` container, which has the Temporal client.
 */
export function triggerLocalSchedule(scheduleId: string): void {
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(API_URL)) throw new Error("triggerLocalSchedule runs only against a local stack");
  const script = [
    "import asyncio, sys",
    "from app.core.config import get_settings",
    "from app.modules.temporal.infrastructure.client import connect_temporal_client",
    "async def main():",
    "    client = await connect_temporal_client(get_settings())",
    "    await client.get_schedule_handle(sys.argv[1]).trigger()",
    "asyncio.run(main())",
  ].join("\n");
  execFileSync("docker", ["exec", process.env.E2E_WORKER_CONTAINER ?? "unified_worker", "python", "-c", script, scheduleId], {
    encoding: "utf-8",
  });
}

/** Polls `read` until `done` accepts its value (webhooks and Temporal workflows settle asynchronously). */
export async function waitFor<T>(
  read: () => Promise<T>,
  done: (value: T) => boolean,
  { timeout = 60_000, interval = 1_500, what = "condition" }: { timeout?: number; interval?: number; what?: string } = {},
): Promise<T> {
  const deadline = Date.now() + timeout;
  let last: T = await read();
  while (!done(last)) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}: ${JSON.stringify(last)?.slice(0, 500)}`);
    await new Promise((resolve) => setTimeout(resolve, interval));
    last = await read();
  }
  return last;
}

/** Stripe test cards (https://docs.stripe.com/testing). */
export const stripeCards = {
  visa: "4242 4242 4242 4242",
  declined: "4000 0000 0000 0002",
  insufficientFunds: "4000 0000 0000 9995",
} as const;

/**
 * Fills Stripe's hosted Checkout page (test mode) with a card and submits it. The page is already
 * on `checkout.stripe.com`. Returns without waiting for the redirect, so callers can assert either
 * the return to the storefront or Stripe's inline decline message.
 */
export async function payOnStripe(page: Page, card: string = stripeCards.visa): Promise<void> {
  await page.waitForURL(/checkout\.stripe\.com/, { timeout: 30_000 });
  const form = stripeForm(page);
  const number = form.locator("#payment-numberInput");
  // Stripe follows the browser's language.
  const cardOption = form.getByText(/^(Card|البطاقة)$/).first();
  await cardOption.waitFor({ timeout: 30_000 });
  // Stripe sometimes shows the payment methods as a collapsed accordion, and a returning customer's saved card first;
  // open the card option.
  if (!(await number.waitFor({ state: "visible", timeout: 3_000 }).then(() => true, () => false))) {
    await cardOption.click();
  }
  await number.waitFor({ timeout: 15_000 });
  const email = form.locator("#linkAuthentication-emailInput");
  // Absent when the email is fixed by the order: `isEditable` alone would wait for it until the test ends.
  if ((await email.isVisible()) && (await email.isEditable())) {
    if (!(await email.inputValue())) await email.fill("e2e-buyer@example.com");
  }
  await number.fill(card);
  await form.locator("#payment-expiryInput").fill("12 / 34");
  await form.locator("#payment-cvcInput").fill("123");
  const name = form.locator("#payment-nameInput");
  if (await name.isVisible().catch(() => false)) await name.fill("E2E Buyer");
  const country = form.locator("#payment-countryInput");
  if (await country.isVisible().catch(() => false)) await country.selectOption("AE");
  // Stripe Link may offer to save the card; keep the test path free of it.
  const saveInfo = form.locator("#payment-linkOptInInput");
  if ((await saveInfo.isVisible()) && (await saveInfo.isChecked())) await saveInfo.uncheck();
  await submitStripe(page);
}

/**
 * Stripe Checkout renders the whole payment form (fields and Pay button) in one Elements iframe. A second
 * one holds the currency selector, when the buyer's own currency is offered.
 */
export function stripeForm(page: Page) {
  return page.frameLocator('iframe[src*="elements-inner"]:not([src*="currency-selector"])').first();
}

export async function submitStripe(page: Page): Promise<void> {
  await stripeForm(page).locator('[data-testid="payment-form-submit-button"]').click();
}

/** A fresh UAE number Tamara's sandbox approves (a reused number is an existing Tamara customer). */
export function tamaraApprovePhone(): string {
  return `+97150${Math.floor(1_000_000 + Math.random() * 8_999_999)}`;
}

/** Tamara's sandbox declines this UAE number (payments/TAMARA.md §7.2). */
export const TAMARA_DECLINE_PHONE = "+971526422337";

/**
 * Walks Tamara's sandbox checkout (payments/TAMARA.md §7.3): send code, read the OTP the sandbox
 * prints on the page, the UAE ID check for new customers, the plan, a Checkout.com test card and its
 * 3DS password. Stops once the browser has left Tamara (success, failure or cancel URL), or once a
 * decline is shown, whichever comes first.
 */
export async function payOnTamara(page: Page): Promise<void> {
  await page.waitForURL(/tamara\.co/, { timeout: 30_000 });
  await page.getByRole("button", { name: "Send code" }).click({ timeout: 30_000 });
  const body = page.locator("body");
  await expect(body).toContainText(/Code:?\s*\d{4}/, { timeout: 30_000 });
  const otp = (await body.innerText()).match(/Code:?\s*(\d{4})/)![1];
  // New customers get a Terms dialog over the OTP field; it can open a few seconds after the code.
  const agree = page.getByRole("button", { name: "Agree" });
  await agree.waitFor({ state: "visible", timeout: 10_000 }).then(() => agree.click()).catch(() => undefined);
  await page.locator(".hidden-otp-input").pressSequentially(otp, { delay: 80 });
  if (await agree.waitFor({ state: "visible", timeout: 2_000 }).then(() => true, () => false)) {
    await agree.click();
    await page.locator(".hidden-otp-input").pressSequentially(otp, { delay: 80 });
  }

  const leftTamara = () => !/tamara\.co|checkout\.com|ckotech\.co/.test(new URL(page.url()).hostname);
  const next = page.getByRole("button", { name: /^get started$|^continue$|^continue to payment$|^pay /i });
  for (let step = 0; step < 8 && !leftTamara(); step++) {
    try {
      await next.first().waitFor({ state: "visible", timeout: 45_000 });
    } catch {
      return; // a decline screen or a redirect: the caller asserts the outcome
    }
    const label = (await next.first().innerText()).trim();
    if (/^pay /i.test(label)) {
      // A returning Tamara customer (e.g. the decline account) has a saved card selected: no fields.
      if (await waitForFrameWith(page, "#checkout-frames-card-number", 8_000)) await fillCheckoutComCard(page);
      await next.first().click();
      // A saved card asks for its CVV in a dialog before charging.
      const cvvDialog = page.getByText("Enter your CVV");
      if (await cvvDialog.waitFor({ state: "visible", timeout: 8_000 }).then(() => true, () => false)) {
        const cvv = (await waitForFrameWith(page, "#checkout-frames-cvv", 5_000)) ?? page.getByPlaceholder("CVV");
        await cvv.pressSequentially("100", { delay: 40 });
        await page.getByRole("button", { name: /confirm order/i }).click();
      }
      await completeCheckoutCom3ds(page);
      return;
    }
    await next.first().click();
    await page.waitForTimeout(1_000);
  }
}

async function fillCheckoutComCard(page: Page): Promise<void> {
  const values: [string, string][] = [
    ["#checkout-frames-card-number", "4242424242424242"],
    ["#checkout-frames-expiry-date", "1230"],
    ["#checkout-frames-cvv", "100"],
  ];
  // Each field lives in its own Checkout.com Frames iframe.
  for (const [selector, value] of values) {
    const deadline = Date.now() + 20_000;
    let field = await findFrameWith(page, selector);
    while (!field) {
      if (Date.now() > deadline) throw new Error(`Checkout.com field ${selector} not found`);
      await page.waitForTimeout(500);
      field = await findFrameWith(page, selector);
    }
    await field.pressSequentially(value, { delay: 40 });
  }
  await page.waitForTimeout(1_500);
}

async function waitForFrameWith(page: Page, selector: string, timeout: number) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const found = await findFrameWith(page, selector);
    if (found || Date.now() > deadline) return found;
    await page.waitForTimeout(500);
  }
}

/** The field in whichever (visible) iframe holds it; card forms can keep hidden copies of a frame. */
async function findFrameWith(page: Page, selector: string) {
  for (const frame of page.frames()) {
    if ((await frame.locator(selector).count().catch(() => 0)) === 0) continue;
    const host = await frame.frameElement().catch(() => null);
    if (host && !(await host.isVisible().catch(() => false))) continue;
    return frame.locator(selector);
  }
  return null;
}

async function completeCheckoutCom3ds(page: Page): Promise<void> {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    const password = await findFrameWith(page, "#password");
    if (password) {
      await password.fill("Checkout1!");
      const frame = page.frames().find((candidate) => candidate.url().includes("/acs/challenge")) ?? page.mainFrame();
      await frame.locator("#txtButton").click();
      return;
    }
    if (!/tamara\.co|checkout\.com|ckotech\.co/.test(new URL(page.url()).hostname)) return;
    await page.waitForTimeout(1_000);
  }
}

/**
 * Runs the Stripe CLI against the backend's sandbox. Set STRIPE_API_KEY to the backend's
 * STRIPE_SECRET_KEY; a live key is refused so these tests can never touch real payments.
 */
export function stripeCli(...args: string[]): string {
  const key = process.env.STRIPE_API_KEY;
  if (!key) throw new Error("Set STRIPE_API_KEY (the backend's sk_test key) to run the Stripe e2e tests");
  if (!key.startsWith("sk_test_")) throw new Error("STRIPE_API_KEY must be a test-mode key (sk_test_…)");
  const output = execFileSync("stripe", args, { encoding: "utf8", timeout: 60_000, env: { ...process.env, STRIPE_API_KEY: key } });
  // The CLI exits 0 on API errors and prints {"error": …}; treat that as a failure.
  if (output.trimStart().startsWith("{")) {
    const parsed = (() => {
      try {
        return JSON.parse(output) as { error?: { message?: string; code?: string } };
      } catch {
        return null;
      }
    })();
    if (parsed?.error) throw new Error(`stripe ${args.slice(0, 3).join(" ")}: ${parsed.error.code ?? ""} ${parsed.error.message ?? ""}`);
  }
  return output;
}

/**
 * Gives the QA customer a monthly subscription without paying: a subscription checkout, then the
 * backend's development-only activation (what Stripe's webhook does after payment). It has no Stripe
 * subscription, so lifecycle actions stay local.
 */
export async function seedSubscription(customer: APIRequestContext): Promise<string> {
  const plans = await json<{ plan_id: string; plan_type: string; billing_interval: string }[]>(
    await customer.get("/api/v1/subscriptions/plans", { params: { audience_type: "individual" } }),
  );
  const plan = plans.find((item) => item.plan_type === "standard" && item.billing_interval === "month") ?? plans[0];
  expect(plan, "a published individual subscription plan").toBeTruthy();
  const checkout = await json<{ order_id: string }>(
    await customer.post("/api/v1/subscriptions/checkout", {
      data: { plan_id: plan.plan_id, success_url: "http://localhost:3000/", cancel_url: "http://localhost:3000/" },
      headers: { "Idempotency-Key": randomUUID() },
    }),
  );
  const subscriptions = await json<{ subscription_id: string }[]>(
    await customer.post(`/api/v1/subscriptions/dev/activate-order/${checkout.order_id}`),
  );
  return subscriptions[0].subscription_id;
}

/**
 * A published product of this type with a current global USD price (≥ $1, or $0 when `free`) that the
 * QA customer has no live access to, cheapest first; null when none. `refundable` also requires an
 * LMS resource mapping (refunds refuse products without one). Read from the local DB: every
 * `/checkout/*` call (quotes included) shares the API's "sensitive" budget of 10 a minute and 100 an
 * hour per customer, and the admin grant options only list the first 50 products by title.
 */
export function pickUnownedProduct(
  productType: string,
  { free = false, refundable = false }: { free?: boolean; refundable?: boolean } = {},
): { product_id: string; product_type: string } | null {
  const email = qa().customer.replace(/'/g, "''");
  const row = localSql(
    `SELECT TOP 1 p.product_id FROM b2c.products p JOIN b2c.prices pr ON pr.product_id = p.product_id
      WHERE p.status = N'published' AND p.product_type = N'${productType}' AND pr.currency_code = N'USD'
        AND pr.country_code IS NULL AND pr.valid_from <= SYSUTCDATETIME()
        AND (pr.valid_to IS NULL OR pr.valid_to > SYSUTCDATETIME())
        AND ${free ? "pr.amount = 0" : "pr.amount >= 1"}
        ${refundable ? "AND EXISTS (SELECT 1 FROM b2c.product_resources r WHERE r.product_id = p.product_id)" : ""}
        AND NOT EXISTS (
          SELECT 1 FROM b2c.entitlements e JOIN b2c.customers c ON c.customer_id = e.customer_id
          WHERE c.email = N'${email}' AND e.product_id = p.product_id AND e.status IN (N'active', N'suspended'))
      GROUP BY p.product_id ORDER BY MIN(pr.amount);`,
  ).trim();
  return row ? { product_id: row.toLowerCase(), product_type: productType } : null;
}

export type StripeCheckoutSession = { order_id: string; payment_intent_id: string; checkout_url: string; amount_minor: number };
export type CustomerEntitlement = { entitlement_id: string; source_id: string | null; status: string; product_id: string };

/** Starts a Stripe checkout as the customer: one product (`product_id`) or, without it, the cart. */
export async function startStripeCheckout(
  customer: APIRequestContext,
  baseURL: string,
  data: Record<string, unknown> = {},
): Promise<StripeCheckoutSession> {
  return json<StripeCheckoutSession>(
    await customer.post("/api/v1/checkout/sessions", {
      data: { provider: "stripe", success_url: `${baseURL}/checkout/success`, cancel_url: `${baseURL}/checkout/cancelled`, ...data },
      headers: { "Idempotency-Key": randomUUID() },
    }),
  );
}

/** The customer's entitlements granted by one order. */
export async function orderAccess(customer: APIRequestContext, orderId: string): Promise<CustomerEntitlement[]> {
  const page = await json<{ items: CustomerEntitlement[] }>(await customer.get("/api/v1/me/entitlements", { params: { limit: 100 } }));
  return page.items.filter((row) => row.source_id?.toLowerCase() === orderId.toLowerCase());
}

/** Pays a Stripe session with a test card and waits until the order's access to `expected` is active. */
export async function payStripeSession(
  page: Page,
  customer: APIRequestContext,
  session: StripeCheckoutSession,
  expected: string[],
  card: string = stripeCards.visa,
): Promise<CustomerEntitlement[]> {
  await page.goto(session.checkout_url);
  await payOnStripe(page, card);
  await page.waitForURL(/\/checkout\/success/, { timeout: 60_000 });
  await waitFor(
    async () => json<{ status: string }>(await customer.get(`/api/v1/payments/intents/${session.payment_intent_id}`)),
    (row) => row.status === "succeeded",
    { timeout: 90_000, what: "payment succeeded" },
  );
  return waitFor(
    () => orderAccess(customer, session.order_id),
    (rows) => expected.every((id) => rows.some((row) => row.product_id.toLowerCase() === id.toLowerCase() && row.status === "active")),
    { timeout: 90_000, what: `access to ${expected.length} product(s)` },
  );
}
