import { expect, test } from "@playwright/test";

import { signInCustomer } from "./support";

/*
 * "Continue learning" leaves for the LMS with the button busy. The browser's back button restores the page
 * as it was: the button must be usable again. The courses and the hand-off are stubbed.
 */

test("back from the LMS, the continue button can be pressed again", async ({ page, context, baseURL }) => {
  await signInCustomer(context, baseURL!);
  await page.route("**/me/lms/courses?**", (route) =>
    route.fulfill({
      json: {
        items: [{ lms_course_id: 990001, title: "دورة تجريبية", progress_percent: 40, status: "in_progress", is_expired: false, has_before_quiz: false }],
        page: 1,
        page_size: 50,
        total_pages: 1,
        fetched_at: new Date().toISOString(),
        cached: false,
      },
    }),
  );
  await page.route("**/me/products?**", (route) => route.fulfill({ json: { items: [], total: 0 } }));
  // The hand-off "succeeds" without leaving the page, so the button stays busy as it does while the LMS opens.
  let launches = 0;
  await page.route("**/api/lms/launch", (route) => {
    launches += 1;
    return route.fulfill({ json: { redirectUrl: "#lms" } });
  });

  await page.goto("/");
  const button = page.getByRole("button", { name: /تابع التعلّم/ });
  await expect(button).toBeVisible({ timeout: 60_000 });
  await button.click();
  await expect.poll(() => launches).toBe(1);
  await expect(button).toBeDisabled();

  // Playwright turns the back/forward cache off: its event is sent by hand.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await expect(button).toBeEnabled();
  await button.click();
  await expect.poll(() => launches).toBe(2);
});
