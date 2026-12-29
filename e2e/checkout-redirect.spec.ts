import { expect, test, type Locator, type Page, type Request } from "@playwright/test";

import { signInCustomer } from "./support";

/*
 * Leaving for the payment page. The order and the provider are stubbed (nothing is created or charged):
 * - a payment page that never answers must not trap the customer behind the spinner;
 * - a late answer to a cancelled attempt must not take them away;
 * - a page that did leave, and came back with the browser's back button, is not a stall;
 * - the coupon shown in the buy-now dialog is the one checkout is asked for.
 */

const PAYMENT_PAGE = "https://checkout.stripe.com/c/pay/cs_test_e2e";
const PLAN = "/subscriptions/mastery-plus-full-library-annual";

const SESSION = {
  order_id: "00000000-0000-4000-8000-000000000001",
  payment_intent_id: "00000000-0000-4000-8000-000000000002",
  provider: "stripe",
  status: "pending",
  amount_minor: 23940,
  currency_code: "USD",
  checkout_url: PAYMENT_PAGE,
};

/** Counts the visits to the payment page; with `hang`, the first one never gets an answer. */
async function stubPaymentPage(page: Page, { hang }: { hang: boolean }) {
  const visits: string[] = [];
  await page.route("https://checkout.stripe.com/**", async (route) => {
    visits.push(route.request().url());
    if (hang && visits.length === 1) return;
    await route.fulfill({ contentType: "text/html", body: "<h1>Payment page</h1>" });
  });
  return visits;
}

/** Presses `text` once it appears, from inside the page: Playwright's own locators wait while a navigation hangs. */
async function pressWhenShown(page: Page, text: string) {
  await page.addInitScript((wanted) => {
    const timer = setInterval(() => {
      const target = [...document.querySelectorAll<HTMLElement>("a, button")].find((node) => node.textContent?.trim() === wanted);
      if (!target) return;
      clearInterval(timer);
      target.click();
    }, 100);
  }, text);
}

/** A press before hydration is lost: wait until React owns the button. */
async function hydrated(button: Locator) {
  await expect
    .poll(() => button.evaluate((node) => Object.keys(node).some((key) => key.startsWith("__reactProps"))), { timeout: 20_000 })
    .toBe(true);
}

async function openPlan(page: Page) {
  await page.goto(PLAN, { waitUntil: "domcontentloaded" });
  const pay = page.getByRole("button", { name: /اشترك الآن/ }).first();
  await hydrated(pay);
  await pay.click();
  return page.getByRole("dialog").getByRole("button", { name: /ادفع بالبطاقة/ });
}

test.beforeEach(async ({ context, baseURL }) => {
  await signInCustomer(context, baseURL!);
});

test("a payment page that hangs can be opened from a link", async ({ page }) => {
  const visits = await stubPaymentPage(page, { hang: true });
  await page.route("**/subscriptions/checkout", (route) => route.fulfill({ status: 201, json: SESSION }));
  await pressWhenShown(page, "افتح صفحة الدفع");
  await (await openPlan(page)).click();
  await expect(page.getByRole("heading", { name: "Payment page" })).toBeVisible({ timeout: 20_000 });
  expect(visits).toEqual([PAYMENT_PAGE, PAYMENT_PAGE]);
});

test("going back frees the pay button, and paying again keeps the same order", async ({ page }) => {
  await stubPaymentPage(page, { hang: true });
  const keys: (string | undefined)[] = [];
  await page.route("**/subscriptions/checkout", (route) => {
    keys.push(route.request().headers()["idempotency-key"]);
    return route.fulfill({ status: 201, json: SESSION });
  });
  await pressWhenShown(page, "العودة والمحاولة مجدداً");
  const pay = await openPlan(page);
  await pay.click();
  await expect.poll(() => keys.length).toBe(1);
  await expect(page.getByText("جارٍ تحويلك إلى صفحة الدفع الآمنة…")).toHaveCount(0, { timeout: 20_000 });
  await expect(pay).toBeEnabled();

  await pay.click();
  await expect(page.getByRole("heading", { name: "Payment page" })).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
});

test("a page that left for the payment page doesn't count as stalled", async ({ page }) => {
  await stubPaymentPage(page, { hang: true });
  await page.route("**/subscriptions/checkout", (route) => route.fulfill({ status: 201, json: SESSION }));
  // Playwright turns the back/forward cache off: its events are sent by hand, from inside the page.
  await page.addInitScript(() => {
    const seen = { stalled: false, overlay: false, afterReturn: true };
    Object.assign(window, { seen });
    const timer = setInterval(() => {
      const text = document.body?.textContent ?? "";
      if (text.includes("لم تفتح صفحة الدفع بعد")) seen.stalled = true;
      if (seen.overlay || !text.includes("جارٍ تحويلك إلى صفحة الدفع الآمنة")) return;
      seen.overlay = true;
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
      setTimeout(() => {
        window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
        setTimeout(() => {
          seen.afterReturn = (document.body.textContent ?? "").includes("جارٍ تحويلك إلى صفحة الدفع الآمنة");
          clearInterval(timer);
          window.stop();
        }, 500);
      }, 7_000);
    }, 50);
  });
  await (await openPlan(page)).click({ noWaitAfter: true });
  await page.waitForTimeout(12_000);
  expect(await page.evaluate(() => (window as unknown as { seen: unknown }).seen)).toEqual({
    stalled: false,
    overlay: true,
    afterReturn: false,
  });
});

test("an order that takes too long can be left, and its late answer doesn't redirect", async ({ page }) => {
  const visits = await stubPaymentPage(page, { hang: false });
  let answer = () => {};
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/subscriptions/checkout", async (route) => {
    await answered;
    await route.fulfill({ status: 201, json: SESSION }).catch(() => undefined);
  });
  const pay = await openPlan(page);
  await pay.click();
  await page.getByRole("button", { name: "العودة والمحاولة مجدداً" }).click({ timeout: 30_000 });
  await expect(pay).toBeEnabled();
  answer();
  await page.waitForTimeout(1_500);
  expect(visits).toHaveLength(0);
  await expect(pay).toBeEnabled();
});

test("the buy-now coupon reaches checkout", async ({ page }) => {
  await stubPaymentPage(page, { hang: false });
  await page.route("**/checkout/product-quote", (route) => {
    const { product_id, quantity } = route.request().postDataJSON();
    return route.fulfill({
      json: {
        product_id,
        quantity,
        currency_code: "USD",
        subtotal_amount_minor: 1000,
        discount_amount_minor: 100,
        tax_amount_minor: 0,
        total_amount_minor: 900,
        coupon: { code: "E2E10", status: "applied", discount_amount_minor: 100 },
        vouchers_applied: [],
        available_vouchers: [],
      },
    });
  });
  let sent: Request | null = null;
  await page.route(/\/checkout\/(create-)?sessions?$/, (route) => {
    sent = route.request();
    return route.fulfill({ status: 201, json: SESSION });
  });
  await page.goto("/search?type=course", { waitUntil: "domcontentloaded" });
  await page.locator('a[href*="/courses/"]').first().click();
  const buy = page.getByRole("button", { name: "اشترِ الآن" }).first();
  await hydrated(buy);
  await buy.click();
  const dialog = page.getByRole("dialog");
  // The code field stays behind its link until the customer asks for it.
  await dialog.getByRole("button", { name: "لديك كود خصم؟" }).click();
  const coupon = dialog.getByPlaceholder("أدخل الكود");
  await coupon.fill("E2E10");
  await coupon.press("Enter");
  await expect(dialog.getByText("E2E10")).toBeVisible();
  await dialog.getByRole("button", { name: /ادفع بالبطاقة/ }).click();
  await expect(page.getByRole("heading", { name: "Payment page" })).toBeVisible();
  expect(sent!.postDataJSON()).toMatchObject({ coupon_code: "E2E10" });
});
