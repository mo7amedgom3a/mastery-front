import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import { customerApi, json, signInCustomer } from "./support";

/*
 * The "complete your subscription" e-mail's support button: `/students/support/new?order=<unpaid order>` opens the
 * ticket form ready for that order, with the customer's e-mail, and the ticket is urgent.
 */

test("help with an unpaid subscription opens an urgent ticket", async ({ page, context, baseURL }) => {
  const api = await customerApi();
  const plans = await json<{ plan_id: string }[]>(
    await api.get("/api/v1/subscriptions/plans", { params: { audience_type: "individual" } }),
  );
  const order = await json<{ order_id: string }>(
    await api.post("/api/v1/subscriptions/checkout", {
      data: { plan_id: plans[0].plan_id, success_url: `${baseURL}/`, cancel_url: `${baseURL}/` },
      headers: { "Idempotency-Key": randomUUID() },
    }),
  );

  await signInCustomer(context, baseURL!);
  await page.goto(`/students/support/new?order=${order.order_id}`);
  await expect(page.getByLabel("بريدك الإلكتروني")).toHaveValue(process.env.QA_CUSTOMER_EMAIL!);
  await expect(page.getByLabel(/نوع المشكلة/).locator("option:checked")).toContainText("الاشتراكات");
  await expect(page.getByLabel(/المنتج أو الطلب المرتبط/)).toHaveValue(new RegExp(`^ORDER:${order.order_id}$`, "i"));
  await expect(page.getByText("حرجة للغاية (URGENT)")).toBeVisible();
  await page.getByLabel(/شرح المشكلة/).fill("صفحة الدفع لا تفتح عندي. [اختبار آلي]");
  await page.screenshot({ path: test.info().outputPath("form.png"), fullPage: true });
  await page.getByRole("button", { name: "إرسال التذكرة" }).click();
  await page.waitForURL(/\/students\/support\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").at(-1);
  const detail = await json<{ ticket: { priority: string; related_entity_id: string } }>(await api.get(`/api/v1/support/tickets/${id}`));
  expect(detail.ticket.priority).toBe("URGENT");
  expect(detail.ticket.related_entity_id.toLowerCase()).toBe(order.order_id.toLowerCase());
  await api.dispose();
});

test("someone else's order changes nothing about the priority", async ({ page, context, baseURL }) => {
  await signInCustomer(context, baseURL!);
  await page.goto(`/students/support/new?order=${randomUUID()}`);
  await expect(page.getByLabel(/نوع المشكلة/).locator("option:checked")).toContainText("الاشتراكات");
  await expect(page.getByLabel(/المنتج أو الطلب المرتبط/)).toHaveValue("");
  await expect(page.getByText("حرجة للغاية (URGENT)")).toHaveCount(0);
});
