import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import { adminApi, customerApi, json, localSql, payOnStripe, qa, signInCustomer, waitFor } from "./support";

/*
 * Launch item 1.2 — the customer's side of access. The QA admin gives the QA customer a short (10-day)
 * course with paid extensions on, and then:
 * - the extension is bought for real (Stripe test mode) and the expiry moves by the bought days;
 * - an expiry in the past (set in the local DB) ends the access on the page and on the server, and an
 *   admin extension brings it back;
 * - a suspension shows the frozen days and the server refuses to open the LMS; reinstatement restores
 *   it; a revocation ends it and the server refuses again.
 * The course's own settings are restored afterwards. Needs the local stack and STRIPE listen.
 */

type Product = {
  product: { product_id: string; slug: string; title: string | null };
  b2c: {
    access_duration_days: number | null;
    extension_enabled: boolean;
    extension_price: number | null;
    extension_duration_days?: number | null;
  } | null;
};

let admin: APIRequestContext;
let customer: APIRequestContext;
let customerRef = "";
let productRef = "";
let original: Product["b2c"] = null;
let entitlementId = "";
let orderId = "";

async function setStatus(action: "suspend" | "reinstate" | "revoke") {
  await json(await admin.post(`/api/v1/admin/entitlements/${entitlementId}/${action}`, { data: { reason: `e2e ${action}` } }));
}

const DAY = 86_400_000;

async function entitlement(): Promise<{ status: string; expires_at: string | null }> {
  const page = await json<{ items: { entitlement_id: string; status: string; expires_at: string | null }[] }>(
    await customer.get("/api/v1/me/entitlements", { params: { limit: 100 } }),
  );
  return page.items.find((row) => row.entitlement_id === entitlementId)!;
}

/** The LMS hand-off the "continue learning" button uses; 404 means the server refuses the access. */
const launch = () => customer.post("/api/v1/me/lms/launch", { data: { entitlement_id: entitlementId } });

async function openTab(page: Page, label: string) {
  await page.goto("/students/access");
  await page.getByRole("button", { name: label, exact: true }).click();
}

test.describe.serial("customer access after admin actions", () => {
  test.beforeAll(async () => {
    admin = await adminApi();
    customer = await customerApi();
    const customers = await json<{ items: { ref: string; email: string | null; source: string }[] }>(
      await admin.get("/api/v1/admin/customers", { params: { query: qa().customer, limit: 5 } }),
    );
    customerRef = customers.items.find((row) => row.source === "b2c" && row.email?.toLowerCase() === qa().customer.toLowerCase())!.ref;
    const options = await json<{ product_id: string; owned: boolean; title: string | null }[]>(
      await admin.get(`/api/v1/admin/customers/${customerRef}/grant-options`, { params: { product_type: "course", limit: 50 } }),
    );
    const option = options.find((row) => !row.owned && row.title);
    test.skip(!option, "no course left to grant");
    productRef = `b2c:${option!.product_id}`;
    original = (await json<Product>(await admin.get(`/api/v1/admin/catalog/products/${productRef}`))).b2c;
    await json(
      await admin.patch(`/api/v1/admin/catalog/products/${productRef}`, {
        data: { access_duration_days: 10, extension_enabled: true, extension_duration_days: 30, extension_price: 9 },
      }),
    );
    const grants = await json<{ order_id: string; product_id: string; status: string }[]>(
      await admin.post(`/api/v1/admin/customers/${customerRef}/grants`, { data: { product_id: option!.product_id, reason: "e2e: customer access" } }),
    );
    orderId = grants.find((row) => row.product_id === option!.product_id && row.status === "active")!.order_id;
    const page = await json<{ items: { entitlement_id: string }[] }>(
      await admin.get(`/api/v1/admin/customers/${customerRef}/entitlements`, { params: { product_id: option!.product_id } }),
    );
    entitlementId = page.items[0].entitlement_id;
  });

  test.afterAll(async () => {
    if (orderId) await admin.delete(`/api/v1/admin/customers/${customerRef}/grants/${orderId}`);
    if (productRef && original) {
      await admin.patch(`/api/v1/admin/catalog/products/${productRef}`, {
        data: {
          access_duration_days: original.access_duration_days,
          extension_enabled: original.extension_enabled,
          ...(original.extension_duration_days ? { extension_duration_days: original.extension_duration_days } : {}),
          ...(original.extension_price != null ? { extension_price: original.extension_price } : {}),
        },
      });
    }
    await admin?.dispose();
    await customer?.dispose();
  });

  test.beforeEach(async ({ context, baseURL }) => {
    await signInCustomer(context, baseURL!);
  });

  test("buying the offered extension adds its days to the expiry", async ({ page, baseURL }) => {
    const before = await entitlement();
    expect(before.status).toBe("active");
    await openTab(page, "الفعّال");
    const extend = page.getByRole("button", { name: /^تمديد الوصول:/ }).first();
    await expect(extend).toBeVisible();
    await extend.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("تمديد الوصول");
    await expect(dialog).toContainText(/\$9(\.00)?/);
    await dialog.getByRole("radio").first().check();
    await dialog.getByRole("button", { name: "ادفع بالبطاقة" }).click();

    await payOnStripe(page);
    await page.waitForURL(new RegExp(`${baseURL}/students/access`), { timeout: 60_000 });
    const after = await waitFor(entitlement, (row) => Date.parse(row.expires_at!) > Date.parse(before.expires_at!) + 29 * DAY, {
      timeout: 90_000,
      what: "expiry moved by the extension",
    });
    expect(after.status).toBe("active");
    expect(Math.round((Date.parse(after.expires_at!) - Date.parse(before.expires_at!)) / DAY)).toBe(30);
  });

  test("an expired access ends on the page and on the server; an admin extension restores it", async ({ page }) => {
    localSql(`UPDATE b2c.entitlements SET expires_at = DATEADD(day, -1, SYSUTCDATETIME()) WHERE entitlement_id = '${entitlementId}'`);
    expect((await entitlement()).status).toBe("expired");
    await expect.poll(async () => (await launch()).status(), { timeout: 30_000 }).toBe(404);
    // It leaves the active tab and is listed under "ended", where renewing it is offered.
    await openTab(page, "الفعّال");
    await expect(page.getByRole("button", { name: /^تمديد الوصول:/ })).toHaveCount(0);
    await openTab(page, "المنتهي");
    await expect(page.getByRole("button", { name: /^تمديد الوصول:/ }).first()).toBeVisible();

    await json(await admin.post(`/api/v1/admin/entitlements/${entitlementId}/extend`, { data: { days: 10, reason: "e2e: restore expired" } }));
    const row = await waitFor(entitlement, (value) => value.status === "active" && Date.parse(value.expires_at!) > Date.now() + 9 * DAY, {
      what: "access active again after the admin extension",
    });
    expect(row.status).toBe("active");
    expect((await launch()).status()).not.toBe(404);
  });

  test("a suspension shows with the frozen days and no way in", async ({ page }) => {
    await setStatus("suspend");
    await openTab(page, "الموقوف");
    const card = page.getByRole("article").filter({ hasText: "وصولك موقوف مؤقتاً" });
    await expect(card).toBeVisible();
    await expect(card).toContainText(/أيامك المتبقية/);
    await expect(card.getByRole("button", { name: /كمّل التعلّم/ })).toHaveCount(0);
    await expect(card.getByRole("link", { name: "تواصل مع الدعم" })).toBeVisible();
    // Hiding the button is not the guard: the server refuses to open the LMS too.
    const refused = await launch();
    expect(refused.status()).toBe(404);
    expect(await refused.text()).toContain("Access is not active");
  });

  test("reinstated access is active again", async ({ page }) => {
    await setStatus("reinstate");
    await openTab(page, "الموقوف");
    await expect(page.getByRole("article").filter({ hasText: "وصولك موقوف مؤقتاً" })).toHaveCount(0);
    await openTab(page, "الفعّال");
    await expect(page.getByRole("button", { name: /^تمديد الوصول:/ }).first()).toBeVisible();
  });

  test("revoked access is listed as ended", async ({ page }) => {
    await setStatus("revoke");
    await openTab(page, "الموقوف");
    await expect(page.getByRole("article").filter({ hasText: "تم إلغاء وصولك" }).first()).toBeVisible();
    expect((await launch()).status()).toBe(404);
  });
});
