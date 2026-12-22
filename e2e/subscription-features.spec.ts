import { randomUUID } from "node:crypto";

import { expect, test, type APIRequestContext } from "@playwright/test";

import { customerApi, json, localSql, signInCustomer } from "./support";

/*
 * What «ماستري بلس» promises is what a subscriber gets. The QA customer takes the published monthly
 * full-library plan with labs (development activation; payment is covered by subscription-stripe.spec):
 * - the library: every published course, recorded diploma and professional certificate program (package)
 *   is granted by the subscription;
 * - the labs: the subscriber picks up to the plan's allowance, a picked lab opens, the next pick is refused;
 * - «مسار التعلّم», «رؤى التعلم» and the certificates page open for the subscriber.
 * The subscription is cancelled at the end.
 */

type Plan = { plan_id: string; slug: string; plan_type: string; billing_interval: string; audience_type: string };
type LabOption = { lab_id: string; slug: string; access_tier: string };
type LabState = { mode: string; allowance: number; used: number; remaining: number; available: LabOption[]; selections: { lab_slug: string | null }[] };

let customer: APIRequestContext;
let subscriptionId = "";

const labState = async () => json<LabState>(await customer.get(`/api/v1/subscriptions/me/${subscriptionId}/labs`));
const labAccess = async (slug: string) =>
  (await json<{ access?: { state: string } }>(await customer.get(`/api/v1/labs/${slug}`))).access?.state;

test.describe.serial("what a Mastery Plus subscriber gets", () => {
  test.beforeAll(async () => {
    customer = await customerApi();
    const mine = await json<{ subscription_id: string; status: string }[]>(await customer.get("/api/v1/subscriptions/me"));
    for (const sub of mine.filter((row) => ["active", "past_due"].includes(row.status))) {
      await customer.post(`/api/v1/subscriptions/me/${sub.subscription_id}/cancel`, { data: { immediate: true } });
    }
    const plans = await json<Plan[]>(await customer.get("/api/v1/subscriptions/plans", { params: { audience_type: "individual" } }));
    const plan =
      plans.find((row) => row.slug === "mastery-plus-full-library-monthly") ??
      plans.find((row) => row.plan_type === "full_library" && row.billing_interval === "month");
    expect(plan, "a published monthly full-library plan (scripts: the prod plan set)").toBeTruthy();
    const checkout = await json<{ order_id: string }>(
      await customer.post("/api/v1/subscriptions/checkout", {
        data: { plan_id: plan!.plan_id, success_url: "http://localhost:3000/", cancel_url: "http://localhost:3000/" },
        headers: { "Idempotency-Key": randomUUID() },
      }),
    );
    const subs = await json<{ subscription_id: string }[]>(await customer.post(`/api/v1/subscriptions/dev/activate-order/${checkout.order_id}`));
    subscriptionId = subs[0].subscription_id;
  });

  test.afterAll(async () => {
    if (subscriptionId) await customer.post(`/api/v1/subscriptions/me/${subscriptionId}/cancel`, { data: { immediate: true } });
    await customer?.dispose();
  });

  test("the library grants every published course, diploma and professional certificate program", () => {
    const sub = subscriptionId.replace(/'/g, "''");
    const rows = localSql(`
      SELECT p.product_type + ':' + CAST(COUNT(*) AS varchar(10)) + ':' + CAST(SUM(CASE WHEN e.entitlement_id IS NULL THEN 0 ELSE 1 END) AS varchar(10))
      FROM b2c.products p
      LEFT JOIN b2c.entitlements e ON e.product_id = p.product_id AND e.source_id = '${sub}' AND e.status = N'active'
      WHERE p.status = N'published' AND p.product_type IN (N'course', N'diploma', N'package')
      GROUP BY p.product_type`)
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => /^\w+:\d+:\d+$/.test(line));
    const byType = Object.fromEntries(rows.map((line) => line.split(":")).map(([type, total, granted]) => [type, { total: +total, granted: +granted }]));
    for (const type of ["course", "diploma", "package"]) {
      expect(byType[type]?.total, `published ${type}s`).toBeGreaterThan(0);
      expect(byType[type].granted, `${type}s granted by the subscription`).toBe(byType[type].total);
    }
  });

  test("the subscriber picks labs up to the allowance, and a picked lab opens", async () => {
    const start = await labState();
    expect(start.mode).toBe("custom");
    expect(start.allowance).toBe(9);
    const plan = start.available.filter((lab) => lab.access_tier === "plan");
    expect(plan.length, "plan labs to pick from").toBeGreaterThan(start.allowance);
    expect(await labAccess(plan[0].slug)).toBe("locked");

    for (const lab of plan.slice(0, start.allowance)) {
      const res = await customer.post(`/api/v1/subscriptions/me/${subscriptionId}/labs`, { data: { lab_id: lab.lab_id } });
      expect(res.status(), `pick ${lab.slug}`).toBe(201);
    }
    const full = await labState();
    expect([full.used, full.remaining]).toEqual([start.allowance, 0]);
    expect(await labAccess(plan[0].slug)).toBe("unlocked");
    expect(await labAccess(plan[start.allowance].slug)).toBe("locked");

    const extra = await customer.post(`/api/v1/subscriptions/me/${subscriptionId}/labs`, { data: { lab_id: plan[start.allowance].lab_id } });
    expect(extra.status()).toBeGreaterThanOrEqual(400);
  });

  test("the smart path, learning insights and certificates open for the subscriber", async ({ page, context, baseURL }) => {
    await signInCustomer(context, baseURL!);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    for (const path of ["/students/learning-path", "/students/insights", "/students/certificates"]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBeLessThan(400);
      await expect(page.getByRole("main")).toBeVisible();
      await expect(page.getByText("حدث خطأ ما")).toHaveCount(0);
    }
    expect((await customer.get("/api/v1/me/certificates")).status()).toBe(200);
    expect(errors).toEqual([]);
  });
});
