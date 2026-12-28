import { expect, test } from "@playwright/test";

import { signInCustomer } from "./support";

/*
 * Finishing onboarding opens the dashboard. The profile and its answers are stubbed (nothing is saved),
 * and reads keep answering "not completed", as a read right after the save can: the customer must not
 * be sent back to the first step.
 */

const PROFILE = {
  customer_id: "00000000-0000-4000-8000-000000000001",
  goal: null,
  domain: null,
  current_level: null,
  weekly_study_minutes: null,
  onboarding_completed_at: null,
  target_skills: [],
};

test("finishing onboarding opens the dashboard, not the first step again", async ({ page, context, baseURL }) => {
  await signInCustomer(context, baseURL!);
  await page.route("**/me/learning-goal-profile", (route) => route.fulfill({ json: PROFILE }));
  let saved = false;
  await page.route("**/me/onboarding/answers", (route) => {
    if (route.request().method() === "POST") saved = true;
    return route.fulfill({ json: [] });
  });

  // From the dashboard, so its "not completed" profile is in memory when onboarding ends.
  await page.goto("/students");
  await page.waitForURL("**/students/onboarding/goal", { timeout: 60_000 });
  await page.getByLabel("هدفك من التعلّم").fill("أريد إدارة فريق");
  await page.getByRole("button", { name: "المالية والمحاسبة" }).click();
  await page.getByRole("button", { name: "التالي", exact: true }).click();
  await page.waitForURL("**/onboarding/skills");
  await page.getByRole("button", { name: "التحليل المالي", exact: true }).click();
  await page.getByRole("button", { name: "التالي", exact: true }).click();
  await page.waitForURL("**/onboarding/strengths");
  await page.getByRole("button", { name: "تخطَّ هذه الخطوة" }).click();
  await page.getByRole("radio", { name: /مبتدئ/ }).click();
  await page.getByRole("button", { name: "أنهِ وأرني اقتراحاتي" }).click();
  await page.waitForURL("**/students/onboarding/start");
  expect(saved).toBe(true);

  await page.getByRole("link", { name: "افتح لوحتك" }).click();
  await page.waitForURL((url) => url.pathname === "/students");
  await page.waitForTimeout(4_000);
  expect(new URL(page.url()).pathname).toBe("/students");
  await expect(page.getByText("جارٍ تحميل لوحتك…")).toHaveCount(0);
});
