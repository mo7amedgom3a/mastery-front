import { expect, test, type APIRequestContext } from "@playwright/test";

import { customerApi, json, payOnStripe, payOnTamara, signInCustomer, tamaraApprovePhone, waitFor } from "./support";

/*
 * «اشترك الآن» opens the pay window. An annual plan paid in advance: two years by card from the plan page, then one more year with Tamara from the
 * renewal reminder's link; and the first choice, a plan that renews by itself. Paid in advance: one payment each, no automatic renewal, and the new year starts where the paid time ends.
 *
 * Tamara's sandbox takes AED 100–2,000 and UAE numbers only, so one year of the plan must cost about $28–$544.
 * Needs the local stack with its Temporal worker, `stripe listen`, and the Tamara sandbox settings.
 */

const PLAN = "mastery-skill-choose5-annual";
const RENEWING_PLAN = "mastery-plus-full-library-annual";
const DAY = 86_400_000;

type Subscription = {
  subscription_id: string;
  plan_slug: string | null;
  status: string;
  auto_renew: boolean;
  current_period_start: string;
  current_period_end: string;
  prepaid_until: string | null;
  renewable_years: number[];
  created_at: string;
};

let customer: APIRequestContext;
let bought: Subscription | null = null;
let renewing: Subscription | null = null;

const mine = async () => json<Subscription[]>(await customer.get("/api/v1/subscriptions/me"));
const utc = (value: string) => Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`);

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  customer = await customerApi();
});

test.afterAll(async () => {
  // Leaves the QA customer without the plans this file bought.
  for (const plan of [bought, renewing]) if (plan) await customer.post(`/api/v1/subscriptions/me/${plan.subscription_id}/cancel`, { data: { immediate: true } });
  await customer.dispose();
});

test("two years paid once by card", async ({ page, context, baseURL }) => {
  const before = new Set((await mine()).map((item) => item.subscription_id));
  await signInCustomer(context, baseURL!);
  await page.goto(`/subscriptions/${PLAN}`);
  await page.getByRole("button", { name: /اشترك الآن/ }).first().click();
  const dialog = page.getByRole("dialog");
  // The card renews by itself unless the customer asks to pay once.
  await dialog.getByRole("button", { name: "أو ادفع مرة واحدة دون تجديد" }).click();
  await dialog.getByRole("radio", { name: "سنتان" }).check();
  await expect(dialog.getByText("الإجمالي (سنتان)")).toBeVisible();
  await dialog.getByRole("button", { name: /ادفع بالبطاقة/ }).click();
  await payOnStripe(page);
  await page.waitForURL(/\/checkout\/success/, { timeout: 45_000 });

  const all = await waitFor(mine, (items) => items.some((item) => !before.has(item.subscription_id)), { what: "the prepaid subscription" });
  bought = all.find((item) => !before.has(item.subscription_id))!;
  expect(bought).toMatchObject({ plan_slug: PLAN, status: "active", auto_renew: false });
  expect(bought.renewable_years.length).toBeGreaterThan(0);
  // Two yearly periods: the first runs now, the time paid for is two years.
  expect((utc(bought.current_period_end) - utc(bought.current_period_start)) / DAY).toBeCloseTo(365, 0);
  expect((utc(bought.prepaid_until!) - utc(bought.current_period_start)) / DAY).toBeCloseTo(730, 0);
  await expect(page.getByText("دون تجديد تلقائي")).toBeVisible({ timeout: 30_000 });
});

test("one more year with Tamara, from the reminder's link", async ({ page, context, baseURL }) => {
  test.setTimeout(300_000);
  test.skip(!bought, "the first payment did not finish");
  await signInCustomer(context, baseURL!);
  await page.goto(`/students/subscription?renew=${bought!.subscription_id}`);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "جدّد اشتراكك" })).toBeVisible({ timeout: 30_000 });
  // Choosing Tamara opens the years to pay for.
  await dialog.getByRole("radio", { name: "تمارا", exact: true }).check();
  await dialog.getByRole("radio", { name: "سنة واحدة" }).check();
  await dialog.getByRole("radio", { name: /الإمارات/ }).click();
  await dialog.getByRole("textbox", { name: /رقم الجوال/ }).fill(tamaraApprovePhone().replace("+971", ""));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await dialog.getByRole("button", { name: "ادفع بالتقسيط مع تمارا" }).click();
  await payOnTamara(page);
  // Tamara's sandbox can hold its own "successful" page for more than a minute before it returns.
  await page.waitForURL(/\/checkout\/success/, { timeout: 150_000 });

  const until = utc(bought!.prepaid_until!);
  const after = await waitFor(
    async () => (await mine()).find((item) => item.subscription_id === bought!.subscription_id)!,
    (item) => utc(item.prepaid_until!) > until,
    { what: "the added year" },
  );
  expect((utc(after.prepaid_until!) - until) / DAY).toBeCloseTo(365, 0);
  // The running year is untouched: the added one comes after the time already paid for.
  expect(after.current_period_end).toBe(bought!.current_period_end);
});

test("a plan that renews by itself, by card only", async ({ page, context, baseURL }) => {
  test.setTimeout(150_000);
  const before = new Set((await mine()).map((item) => item.subscription_id));
  await signInCustomer(context, baseURL!);
  await page.goto(`/subscriptions/${RENEWING_PLAN}`);
  await page.getByRole("button", { name: /اشترك الآن/ }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("radio", { name: "تجديد تلقائي" })).toBeChecked();
  await expect(dialog.getByText(/وتلغيه متى شئت/)).toBeVisible();
  // Tamara pays once, so it can't be chosen together with the renewing card.
  await expect(dialog.getByRole("radio", { name: "تمارا", exact: true })).not.toBeChecked();
  await dialog.getByRole("button", { name: /ادفع بالبطاقة/ }).click();
  await payOnStripe(page);
  await page.waitForURL(/\/checkout\/success/, { timeout: 45_000 });
  const all = await waitFor(mine, (items) => items.some((item) => !before.has(item.subscription_id)), { what: "the renewing subscription" });
  renewing = all.find((item) => !before.has(item.subscription_id))!;
  expect(renewing).toMatchObject({ plan_slug: RENEWING_PLAN, status: "active", auto_renew: true, prepaid_until: null });
});
