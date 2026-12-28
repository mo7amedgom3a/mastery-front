import { expect, test, type APIRequestContext } from "@playwright/test";

import { adminApi, customerApi, json, payOnStripe, signInCustomer, waitFor } from "./support";

/*
 * Direct installments: the plan and its dates in the pay dialog, an empty consent box, the first payment on
 * Stripe's page, then the schedule in «أقساطي».
 *
 * Needs the local stack with its Temporal worker and `stripe listen`. The bundle must be one the QA customer doesn't
 * own, priced above the minimum for installments, with two active installment plans, «3 دفعات» and
 * «6 دفعات». The contract is cancelled at the end, so the test can run again.
 */

const SLUG = process.env.E2E_INSTALLMENTS_SLUG ?? "leadership-strategy-bundle";

/** An annual plan with an active installment plan. */
const PLAN = process.env.E2E_INSTALLMENTS_PLAN ?? "mastery-plus-full-library-annual";

type Contract = { contract_id: string; status: string; remaining_minor: number; payments_count: number; card_last4: string | null; installments: { status: string }[] };

let customer: APIRequestContext;
let admin: APIRequestContext;
let contract: Contract | null = null;

const mine = async () => (await json<{ items: Contract[] }>(await customer.get("/api/v1/installments/me"))).items;

test.describe.configure({ mode: "serial" });
test.use({ actionTimeout: 20_000 });

test.beforeAll(async () => {
  [customer, admin] = await Promise.all([customerApi(), adminApi()]);
});

test.afterAll(async () => {
  if (contract) await admin.post(`/api/v1/admin/installments/${contract.contract_id}/cancel`, { data: { reason: "اختبار آلي" } });
  await Promise.all([customer.dispose(), admin.dispose()]);
});

test("the first payment needs the customer's consent", async ({ page, context, baseURL }) => {
  test.setTimeout(150_000);
  const before = new Set((await mine()).map((item) => item.contract_id));
  await signInCustomer(context, baseURL!);
  await page.goto(`/bundles/${SLUG}`);
  await page.getByRole("button", { name: /اشتر/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: "تقسيط مباشر من ماستري" }).check();
  await dialog.getByRole("radio", { name: "3 دفعات" }).click();
  await dialog.getByRole("radio", { name: "ريال سعودي" }).click();
  await expect(dialog.getByText("جدول الأقساط: 3 دفعات")).toBeVisible();
  await expect(dialog.getByText("إجمالي الأقساط")).toBeVisible();

  const consent = dialog.getByRole("checkbox", { name: /أوافق على سحب هذه الأقساط/ });
  const pay = dialog.getByRole("button", { name: /ادفع القسط الأول/ });
  await expect(consent).not.toBeChecked();
  await expect(pay).toBeDisabled();
  await consent.check();
  await expect(pay).toBeEnabled();
  // What was agreed to is one plan: another plan asks again.
  await dialog.getByRole("radio", { name: "6 دفعات" }).click();
  await expect(consent).not.toBeChecked();
  await dialog.getByRole("radio", { name: "3 دفعات" }).click();
  await consent.check();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await pay.click();
  await payOnStripe(page);
  await page.waitForURL(/\/checkout\/success/, { timeout: 45_000 });
  await expect(page.getByText("هذا القسط الأول من 3")).toBeVisible({ timeout: 45_000 });

  const all = await waitFor(mine, (items) => items.some((item) => !before.has(item.contract_id) && item.status === "active"), { what: "the active contract" });
  contract = all.find((item) => !before.has(item.contract_id))!;
  expect(contract).toMatchObject({ payments_count: 3, card_last4: "4242" });
  expect(contract.installments.map((item) => item.status)).toEqual(["paid", "scheduled", "scheduled"]);
});

test("the schedule is in the student's area", async ({ page, context, baseURL }) => {
  test.skip(!contract, "the first payment did not finish");
  await signInCustomer(context, baseURL!);
  await page.goto("/students/installments");
  await page.locator(`a[href$="${contract!.contract_id}"]`).click();
  await expect(page.getByRole("heading", { name: "جدول الأقساط" })).toBeVisible();
  await expect(page.getByText("مدفوع", { exact: true })).toHaveCount(1);
  const change = page.getByRole("button", { name: "غيّر البطاقة" });
  await expect(change).toBeDisabled();
  await page.getByRole("checkbox", { name: /أوافق على سحب الأقساط الباقية/ }).check();
  await change.click();
  await page.waitForURL(/checkout\.stripe\.com/, { timeout: 30_000 });
});

test("one year of a subscription can be split, more years can't", async ({ page, context, baseURL }) => {
  await signInCustomer(context, baseURL!);
  await page.goto(`/subscriptions/${PLAN}`);
  await page.getByRole("button", { name: "ادفع مقدماً أو بالتقسيط" }).first().click();
  const dialog = page.getByRole("dialog");
  const direct = dialog.getByRole("radio", { name: "تقسيط مباشر من ماستري" });
  await direct.check();
  await expect(dialog.getByText(/جدول الأقساط:/)).toBeVisible();
  await dialog.getByRole("radio", { name: "سنتان" }).check();
  await expect(dialog.getByText("التقسيط المباشر لاشتراك سنة واحدة. اختر سنة واحدة لتستخدمه.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: /ادفع القسط الأول/ })).toHaveCount(0);
  await dialog.getByRole("radio", { name: "سنة واحدة" }).check();
  await expect(dialog.getByRole("button", { name: /ادفع القسط الأول/ })).toBeDisabled();
  await dialog.getByRole("checkbox", { name: /أوافق على سحب هذه الأقساط/ }).check();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await expect(dialog.getByRole("button", { name: /ادفع القسط الأول/ })).toBeEnabled();
});

test("the terms page tells the rules staff set", async ({ page, baseURL }) => {
  const policy = await json<{ minimum_price_sar: number; second_retry_days: number }>(await customer.get("/api/v1/installments/policy"));
  await page.goto(`${baseURL}/terms/installments#late`);
  await expect(page.getByRole("heading", { level: 1, name: "شروط التقسيط وتفاصيل الدفع" })).toBeVisible();
  await expect(page.getByText(`نحاول مرة أخيرة بعد ${policy.second_retry_days}`)).toBeVisible();
  await page.getByRole("navigation", { name: "محتويات الصفحة" }).getByRole("link", { name: "ما الذي يمكن تقسيطه مباشرة" }).click();
  await expect(page.getByText(`البرامج التي سعرها ${policy.minimum_price_sar.toLocaleString("en-US")} ريال سعودي`)).toBeVisible();
});
