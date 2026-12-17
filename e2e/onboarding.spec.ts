import { expect, test, type Page } from "@playwright/test";

import { localSql, qa, signInCustomer } from "./support";

/**
 * Onboarding end to end: fields, their Arabic skills (and those of other fields), weekly time, then the results with the
 * agent's message and reasons. Needs a model key on the backend; without one the reasons come from the catalog.
 */

const CUSTOMER = () => `(SELECT customer_id FROM b2c.customers WHERE normalized_email = '${qa().customer.toLowerCase()}')`;
const SHOTS = process.env.E2E_SHOTS;

async function shot(page: Page, name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize()?.width}.png`, fullPage: true });
}

const next = (page: Page) => page.getByRole("button", { name: "التالي", exact: true }).click();

test.beforeEach(async ({ context, baseURL }) => {
  for (const table of ["customer_recommendation_advice", "customer_onboarding_answers", "customer_target_skills", "customer_learning_profiles"]) {
    localSql(`DELETE FROM b2c.${table} WHERE customer_id = ${CUSTOMER()}`);
  }
  await signInCustomer(context, baseURL!);
});

test("a new learner picks skills by field and gets explained recommendations", async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/students/onboarding/goal");
  await page.getByLabel("هدفك من التعلّم").fill("أريد الانتقال إلى وظيفة محلل مالي في شركة تأمين");
  await page.getByRole("button", { name: "المالية والمحاسبة" }).click();
  await page.getByRole("button", { name: "قطاع التأمين" }).click();
  await shot(page, "1-goal");
  await next(page);

  await expect(page.getByRole("heading", { name: "ما المهارات التي تريد اكتسابها؟" })).toBeVisible();
  for (const field of ["المالية والمحاسبة", "قطاع التأمين"]) {
    const chips = page.getByRole("group", { name: field }).getByRole("button");
    expect(await chips.count()).toBeGreaterThanOrEqual(6);
    for (const name of await chips.allTextContents()) expect(name).toMatch(/[ء-ي]/);
  }
  await expect(page.getByRole("heading", { name: "مهارات من مجالات أخرى" })).toBeVisible();
  await page.getByRole("button", { name: "التحليل المالي", exact: true }).click();
  await page.getByRole("button", { name: "تعويضات التأمين", exact: true }).click();
  // A skill of a field that was not chosen.
  await page.getByText("الذكاء الاصطناعي وتكنلوجيا المعلومات").click();
  await page.getByRole("button", { name: "إكسل", exact: true }).click();
  await shot(page, "2-skills");
  await next(page);

  await expect(page.getByRole("heading", { name: "ما المهارات التي تتقنها بالفعل؟" })).toBeVisible();
  await expect(page.getByRole("button", { name: "التحليل المالي", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "المحاسبة", exact: true }).click();
  await shot(page, "3-strengths");
  await next(page);

  await expect(page.getByText("وقت التعلّم الأسبوعي (اختياري)")).toBeVisible();
  await page.getByRole("radio", { name: /مبتدئ/ }).click();
  await page.getByRole("button", { name: "أكثر من 3 ساعات" }).click();
  await shot(page, "4-level");
  await page.getByRole("button", { name: "أنهِ وأرني اقتراحاتي" }).click();

  await page.waitForURL("**/students/onboarding/start");
  await expect(page.getByText("لماذا نرشّحه لك").first()).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText(/^أهلًا/)).toBeVisible();
  await expect(page.getByText(/^أهلًا/)).not.toContainText("@");
  // The agent's picks come first, in its order.
  const reasons = localSql(
    `SELECT JSON_VALUE(p.value, '$.reason') FROM b2c.customer_recommendation_advice a CROSS APPLY OPENJSON(a.picks_json) p WHERE a.customer_id = ${CUSTOMER()} ORDER BY CAST(p.[key] AS INT)`,
  ).split("\n");
  const cards = page.getByRole("listitem").filter({ hasText: "لماذا نرشّحه لك" });
  for (const [index, reason] of reasons.slice(0, 6).entries()) await expect(cards.nth(index)).toContainText(reason.trim());
  await page.waitForTimeout(1_500);
  await shot(page, "5-results");
  expect(localSql(`SELECT weekly_study_minutes FROM b2c.customer_learning_profiles WHERE customer_id = ${CUSTOMER()}`)).toBe("240");

  // Editing the answers: same place, no second welcome.
  await page.goto("/students/profile");
  await expect(page.getByText("أكثر من 3 ساعات")).toBeVisible();
  await shot(page, "6-profile");
  await page.getByRole("button", { name: "عدّل إجاباتك" }).click();
  await page.getByLabel("هدفك من التعلّم").fill("أريد إدارة فريق التعويضات");
  await next(page);
  await next(page);
  await next(page);
  await page.getByRole("button", { name: "أنهِ وأرني اقتراحاتي" }).click();
  await page.waitForURL("**/students/onboarding/start");
  await expect(page.getByText("لماذا نرشّحه لك").first()).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText(/^أهلًا/)).toHaveCount(0);
  await shot(page, "7-results-edited");

  await page.goto("/students");
  await expect(page.getByText("لماذا نرشّحه لك").first()).toBeVisible({ timeout: 60_000 });
  await shot(page, "8-dashboard");
  await page.goto("/students/insights");
  await expect(page.getByText("هدفك الأسبوعي", { exact: true })).toBeVisible();
  await shot(page, "9-insights");
  expect(errors).toEqual([]);
});
