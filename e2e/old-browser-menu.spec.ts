import { devices, expect, test, type Page } from "@playwright/test";

/*
 * Browsers without the popover API (iOS below 17): the closed menu once lay invisible over the page and took every
 * tap. The API is removed before the page loads, and the attribute as soon as React writes it.
 */
test.use({ viewport: devices["iPhone 13"].viewport, isMobile: true, hasTouch: true });

async function withoutPopover(page: Page) {
  await page.addInitScript(() => {
    for (const name of ["popover", "showPopover", "hidePopover", "togglePopover"]) {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
    }
    const strip = () => document.querySelectorAll("[popover]").forEach((node) => node.removeAttribute("popover"));
    new MutationObserver(strip).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["popover"] });
  });
}

test("the page takes taps, and the menu opens and closes", async ({ page }) => {
  await withoutPopover(page);
  await page.goto("/subscriptions", { waitUntil: "load" });
  const menu = page.locator("#mobile-nav");
  await expect(menu).toBeHidden();
  expect(await page.evaluate(() => Boolean(document.elementFromPoint(195, 400)?.closest("#mobile-nav")))).toBe(false);

  await page.getByRole("button", { name: "فتح القائمة" }).tap();
  await expect(menu).toBeVisible();
  expect(await page.evaluate(() => Boolean(document.elementFromPoint(195, 400)?.closest("#mobile-nav")))).toBe(true);
  await page.screenshot({ path: test.info().outputPath("old-menu.png") });
  await page.getByRole("button", { name: "إغلاق القائمة" }).tap();
  await expect(menu).toBeHidden();
});

test("the search filters open and close", async ({ page }) => {
  await withoutPopover(page);
  await page.goto("/search?type=course", { waitUntil: "load" });
  const drawer = page.locator(".filter-drawer");
  await expect(drawer).toBeHidden();
  await page.locator(`button[popovertarget]:not([popovertarget="mobile-nav"])`).first().tap();
  await expect(drawer).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("old-filters.png") });
  await drawer.locator('button[popovertargetaction="hide"]').first().tap();
  await expect(drawer).toBeHidden();
});

test("a current browser still uses the native popover", async ({ page }) => {
  await page.goto("/subscriptions", { waitUntil: "load" });
  const menu = page.locator("#mobile-nav");
  await expect(menu).toBeHidden();
  await page.getByRole("button", { name: "فتح القائمة" }).tap();
  await expect(menu).toBeVisible();
  expect(await menu.evaluate((node) => node.matches(":popover-open"))).toBe(true);
  await page.getByRole("button", { name: "إغلاق القائمة" }).tap();
  await expect(menu).toBeHidden();
});
