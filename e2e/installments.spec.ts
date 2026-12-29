import { expect, test, type APIRequestContext } from "@playwright/test";

import { adminApi, customerApi, json, payOnStripe, signInCustomer, waitFor } from "./support";

/*
 * Direct installments: the «تقسيط شهري» way of the pay window with its plans and dates, an empty consent box, the first payment on
 * Stripe's page, then the schedule in «أقساطي».
 *
 * Needs the local stack with its Temporal worker and `stripe listen`. The bundle must be one the QA customer doesn't
 * own, offered with the default plans, «3 دفعات» and «6 دفعات». The contract is cancelled at the end, so the test can run again.
 */

const SLUG = process.env.E2E_INSTALLMENTS_SLUG ?? "leadership-strategy-bundle";

/** An annual plan for individuals. */
const PLAN = process.env.E2E_INSTALLMENTS_PLAN ?? "mastery-plus-full-library-annual";

type Contract = { contract_id: string; status: string; remaining_minor: number; payments_count: number; card_last4: string | null; installments: { status: string }[] };

let customer: APIRequestContext;
let admin: APIRequestContext;
let contract: Contract | null = null;
let planContract: Contract | null = null;

const mine = async () => (await json<{ items: Contract[] }>(await customer.get("/api/v1/installments/me"))).items;

test.describe.configure({ mode: "serial" });
test.use({ actionTimeout: 20_000 });

test.beforeAll(async () => {
  [customer, admin] = await Promise.all([customerApi(), adminApi()]);
});

test.afterAll(async () => {
  for (const open of [contract, planContract]) if (open) await admin.post(`/api/v1/admin/installments/${open.contract_id}/cancel`, { data: { reason: "اختبار آلي" } });
  await Promise.all([customer.dispose(), admin.dispose()]);
});

test("the first payment needs the customer's consent", async ({ page, context, baseURL }) => {
  test.setTimeout(150_000);
  const before = new Set((await mine()).map((item) => item.contract_id));
  await signInCustomer(context, baseURL!);
  await page.goto(`/bundles/${SLUG}`);
  await page.getByRole("button", { name: /اشتر/ }).first().click();
  const dialog = page.getByRole("dialog");
  // One page: the card is chosen first, installments are one more way to pay under it.
  await expect(dialog.getByRole("radio", { name: "تقسيط شهري" })).not.toBeChecked();
  await dialog.getByRole("radio", { name: "تقسيط شهري" }).check();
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

test("one year of a subscription is bought with its first payment", async ({ page, context, baseURL }) => {
  test.setTimeout(150_000);
  const before = new Set((await mine()).map((item) => item.contract_id));
  await signInCustomer(context, baseURL!);
  await page.goto(`/subscriptions/${PLAN}`);
  await expect(page.getByRole("button", { name: "ادفع مقدماً أو بالتقسيط" })).toHaveCount(0);
  await page.getByRole("button", { name: /اشترك الآن/ }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("radio", { name: /بطاقة/ })).toBeChecked();
  await dialog.getByRole("radio", { name: "تقسيط شهري" }).check();
  await expect(dialog.getByText(/جدول الأقساط:/)).toBeVisible();
  await expect(dialog.getByRole("radio", { name: /بطاقة/ })).not.toBeChecked();
  // A code can still be typed once installments are chosen.
  await dialog.getByRole("button", { name: /لديك كود/ }).click();
  await dialog.getByPlaceholder("أدخل الكود").fill("NOSUCHCODE");
  await dialog.getByRole("button", { name: "تطبيق" }).click();
  await expect(dialog.getByText("الكود غير صحيح.")).toBeVisible();
  await expect(dialog.getByRole("radio", { name: "تقسيط شهري" })).toBeChecked();
  const pay = dialog.getByRole("button", { name: /ادفع القسط الأول/ });
  await expect(pay).toBeDisabled();
  await dialog.getByRole("checkbox", { name: /أوافق على سحب هذه الأقساط/ }).check();
  await expect(pay).toBeEnabled();
  await pay.click();
  await payOnStripe(page);
  await page.waitForURL(/\/checkout\/success/, { timeout: 45_000 });
  const all = await waitFor(mine, (items) => items.some((item) => !before.has(item.contract_id) && item.status === "active"), { what: "the active plan contract" });
  planContract = all.find((item) => !before.has(item.contract_id))!;
  const subscriptions = await json<{ subscription_id: string; plan_slug: string; status: string; auto_renew: boolean }[]>(await customer.get("/api/v1/subscriptions/me"));
  const subscription = subscriptions.find((item) => item.plan_slug === PLAN && item.status === "active")!;
  expect(subscription).toMatchObject({ auto_renew: false });
  await customer.post(`/api/v1/subscriptions/me/${subscription.subscription_id}/cancel`, { data: { immediate: true } });
});

test("staff switch installments off for one product, by price and for everyone", async ({ page, context, baseURL }) => {
  test.setTimeout(150_000);
  const settings = await json<Record<string, unknown>>(await admin.get("/api/v1/admin/installments/settings"));
  const products = await json<{ items: { product_id: string; title: string; price_sar: number }[] }>(
    await admin.get("/api/v1/admin/installments/products", { params: { product_type: "bundle", limit: 100 } }),
  );
  await signInCustomer(context, baseURL!);
  await page.goto(`/bundles/${SLUG}`);
  const title = (await page.getByRole("heading", { level: 1 }).innerText()).trim();
  const product = products.items.find((item) => item.title.trim() === title);
  expect(product, title).toBeTruthy();
  const setMode = async (mode: string) => json(await admin.put("/api/v1/admin/installments/products/mode", { data: { product_ids: [product!.product_id], mode } }));
  const setPolicy = async (patch: Record<string, unknown>) => json(await admin.put("/api/v1/admin/installments/settings", { data: { ...settings, ...patch } }));
  const way = async () => {
    await page.reload();
    const quote = page.waitForResponse((response) => response.url().includes("/installments/quote") && response.ok());
    await page.getByRole("button", { name: /اشتر/ }).first().click();
    await quote;
    await expect(page.getByRole("dialog").getByRole("button", { name: /ادفع بالبطاقة/ })).toBeVisible();
    return page.getByRole("dialog").getByRole("radio", { name: "تقسيط شهري" });
  };
  try {
    await expect(await way()).toBeVisible();
    await setMode("off");
    await expect(await way()).toHaveCount(0);
    await setMode("default");
    // Dearer than the range: hidden, until staff make an exception for it.
    await setPolicy({ minimum_price_sar: 0, maximum_price_sar: Math.floor(product!.price_sar) - 1 });
    await expect(await way()).toHaveCount(0);
    await setMode("on");
    await expect(await way()).toBeVisible();
    await setPolicy({ is_enabled: false });
    await expect(await way()).toHaveCount(0);
  } finally {
    await setPolicy({});
    await setMode("default");
  }
});

test("the terms page tells the rules staff set", async ({ page, baseURL }) => {
  const policy = await json<{ minimum_price_sar: number; maximum_price_sar: number | null; second_retry_days: number }>(await customer.get("/api/v1/installments/policy"));
  await page.goto(`${baseURL}/terms/installments#late`);
  await expect(page.getByRole("heading", { level: 1, name: "شروط التقسيط وتفاصيل الدفع" })).toBeVisible();
  await expect(page.getByText(`نحاول مرة أخيرة بعد ${policy.second_retry_days}`)).toBeVisible();
  await page.getByRole("navigation", { name: "محتويات الصفحة" }).getByRole("link", { name: "ما الذي يمكن تقسيطه مباشرة" }).click();
  const range = policy.minimum_price_sar || policy.maximum_price_sar ? /الدورات والدبلومات والحزم التي سعرها/ : /الدورات والدبلومات والحزم، ما لم نستثنِ/;
  await expect(page.getByText(range)).toBeVisible();
});
