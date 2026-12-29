import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import { adminApi, customerApi, json, orderAccess, payOnStripe, payOnTamara, signInCustomer, tamaraApprovePhone, waitFor } from "./support";

/*
 * Buying a course on a phone by pressing what the customer presses: the product's pay window by card and with
 * Tamara, and the cart by card. The price on the pay button must be the price the order is charged.
 *
 * Needs the local stack with its Temporal worker, `stripe listen` and the Tamara sandbox (AED 100–2,000, so a course
 * of about $30–$500). Every access a test opens is revoked, so the test can run again.
 */

type Course = { product_id: string; slug: string; title: string; price: { amount: number; currency_code: string } | null };
type Payment = { status: string; amount_minor: number; currency_code: string };

test.use({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });

let customer: APIRequestContext;
let admin: APIRequestContext;
let course: Course;
const opened: string[] = [];

test.beforeAll(async () => {
  [customer, admin] = await Promise.all([customerApi(), adminApi()]);
  const [products, owned] = await Promise.all([
    json<{ items: Course[] }>(await customer.get("/api/v1/catalog/products", { params: { product_type: "course", limit: 100 } })),
    json<{ items: { product_id: string; status: string }[] }>(await customer.get("/api/v1/me/entitlements", { params: { limit: 100 } })),
  ]);
  const has = new Set(owned.items.filter((row) => row.status !== "revoked").map((row) => row.product_id.toLowerCase()));
  course = products.items.find((item) => item.price?.currency_code === "USD" && Number(item.price.amount) >= 30 && Number(item.price.amount) <= 500 && !has.has(item.product_id.toLowerCase()))!;
  expect(course, "a course in Tamara's sandbox range that the QA customer does not own").toBeTruthy();
});

test.afterEach(async () => {
  while (opened.length) {
    for (const row of await orderAccess(customer, opened.pop()!)) {
      if (row.status !== "revoked") await admin.post(`/api/v1/admin/entitlements/${row.entitlement_id}/revoke`, { data: { reason: "e2e: purchase cleanup" } });
    }
  }
});

test.afterAll(async () => {
  await Promise.all([customer.dispose(), admin.dispose()]);
});

/** Presses the pay button, pays on the provider's pages, and waits for the thank-you page and the access. */
async function payAndOpen(page: Page, press: () => Promise<void>, pay: (page: Page) => Promise<void>): Promise<Payment> {
  await press();
  await pay(page);
  await page.waitForURL(/\/checkout\/success/, { timeout: 150_000 });
  const back = new URL(page.url()).searchParams;
  opened.push(back.get("order_id")!);
  await expect(page.getByRole("heading", { name: "شكراً لك! تمّ الدفع بنجاح" })).toBeVisible({ timeout: 60_000 });
  await waitFor(
    () => orderAccess(customer, back.get("order_id")!),
    (rows) => rows.some((row) => row.status === "active" && row.product_id.toLowerCase() === course.product_id.toLowerCase()),
    { what: "access to the course" },
  );
  // What the provider was asked for, read back from the payment.
  return json<Payment>(await customer.get(`/api/v1/payments/intents/${back.get("payment_intent_id")}`));
}

async function openWindow(page: Page) {
  await page.goto(`/courses/${course.slug.replace(/^course-(?=\d+$)/, "")}`, { waitUntil: "load" });
  const buy = page.getByRole("button", { name: "اشترِ الآن" }).first();
  await expect.poll(() => buy.evaluate((node) => Object.keys(node).some((key) => key.startsWith("__reactProps"))), { timeout: 30_000 }).toBe(true);
  await buy.click();
  return page.getByRole("dialog");
}

/** "$1,250.50" in a button's text, in cents. */
const cents = (text: string) => Math.round(Number(/\$([\d,.]+)/.exec(text)![1].replaceAll(",", "")) * 100);

test("a course by card from its pay window", async ({ page, context, baseURL }) => {
  test.setTimeout(180_000);
  await signInCustomer(context, baseURL!);
  const dialog = await openWindow(page);
  const pay = dialog.getByRole("button", { name: /ادفع بالبطاقة · \$/ });
  await expect(pay).toBeInViewport();
  const shown = cents(await pay.innerText());
  const payment = await payAndOpen(page, () => pay.click(), payOnStripe);
  expect(payment).toMatchObject({ status: "succeeded", amount_minor: shown, currency_code: "USD" });
});

test("a course with Tamara from its pay window", async ({ page, context, baseURL }) => {
  test.setTimeout(300_000);
  await signInCustomer(context, baseURL!);
  const dialog = await openWindow(page);
  await dialog.getByRole("radio", { name: "تمارا", exact: true }).check();
  await dialog.getByRole("radio", { name: /الإمارات/ }).click();
  const pay = dialog.getByRole("button", { name: "ادفع بالتقسيط مع تمارا" });
  await expect(pay).toBeDisabled();
  await dialog.getByRole("textbox", { name: /رقم الجوال/ }).fill(tamaraApprovePhone().replace("+971", ""));
  const aed = /AED ([\d,.]+)/.exec(await dialog.innerText())![1].replaceAll(",", "");
  const payment = await payAndOpen(page, () => pay.click(), payOnTamara);
  expect(payment).toMatchObject({ status: "succeeded", amount_minor: Math.round(Number(aed) * 100), currency_code: "AED" });
});

test("the cart by card", async ({ page, context, baseURL }) => {
  test.setTimeout(180_000);
  const cart = await json<{ lines: { product_id: string }[] }>(await customer.get("/api/v1/cart"));
  if (!cart.lines.some((line) => line.product_id.toLowerCase() === course.product_id.toLowerCase())) {
    await json(await customer.post("/api/v1/cart/items", { data: { product_id: course.product_id, quantity: 1, currency_code: "USD" } }));
  }
  await signInCustomer(context, baseURL!);
  await page.goto("/students/cart", { waitUntil: "load" });
  await expect(page.getByRole("radio", { name: "بطاقة ائتمانية أو مدى" })).toBeChecked({ timeout: 30_000 });
  const pay = page.getByRole("button", { name: /أتمم الدفع · \$/ });
  const shown = cents(await pay.innerText());
  const payment = await payAndOpen(page, () => pay.click(), payOnStripe);
  expect(payment).toMatchObject({ status: "succeeded", amount_minor: shown, currency_code: "USD" });
});
