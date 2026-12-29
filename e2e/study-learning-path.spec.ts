import { expect, test, type Page } from "@playwright/test";

/**
 * «ماستري الذكي»: an answer that hands a plan to the path builder, a long first message, and notes about the
 * student's work. The API is mocked, so no session, model or database is needed.
 */
const ID = "10000000-0000-4000-8000-000000000001";
const RUN = "20000000-0000-4000-8000-000000000001";
const PATH = "30000000-0000-4000-8000-000000000001";
const STARTED = new Date().toISOString();
/** As the API sends it: UTC without a zone. */
const LATER = new Date(Date.now() + 60_000).toISOString().replace("Z", "");
const ANSWER = {
  type: "final", kind: "chat", text: "أبني لك الآن مسارًا يجمع التفويض وإدارة المشاريع.", citations: [], suggestions: [], follow_ups: [],
  search_query: null, artifacts: [], plan: null, learning_path: { status: "building", started_at: STARTED }, memory: { saved: ["m1"], forgotten: 0 },
};
const NOTE = { memory_id: "m1", kind: "background", text: "تدير شركة تطبيقات من ثمانية أشخاص", source: "agent", created_at: STARTED };

async function open(page: Page, { built = () => true, home = {} }: { built?: () => boolean; home?: Record<string, unknown> } = {}) {
  const sent: string[] = [];
  const limits = { messages_limit: 50, messages_used: 1, messages_left: 49, items_limit: 10, items_used: 0, items_left: 10, plan: true, resets_at: LATER };
  await page.context().addCookies(["b2c_session", "b2c_access_token"].map((name) => ({ name, value: "1", url: test.info().project.use.baseURL! })));
  await page.route("**/api/b2c/**", (route) => route.fulfill({ status: 404, json: { detail: "mocked" } }));
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { customer: { customer_id: ID, email: "test@example.test", full_name: "Test" }, refreshable: false } }));
  await page.route("**/api/b2c/**/me/study", (route) => route.fulfill({ json: { enabled: true, limits, courses: [{ course_id: ID, title: "أساسيات التفويض", slug: "delegation", kind: "course", lessons: 10, searchable_lessons: 10 }], modes: ["direct"], partial: false } }));
  await page.route("**/me/study/memory", (route) => route.fulfill({ json: { enabled: true, notes: [NOTE], limit: 30 } }));
  await page.route("**/me/study/conversations", (route) => route.fulfill({ json: [] }));
  await page.route("**/me/study/artifacts", (route) => route.fulfill({ json: [] }));
  await page.route("**/me/study/turns", (route) => {
    sent.push(route.request().postDataJSON().message);
    return route.fulfill({ status: 202, json: { run_id: RUN, conversation_id: ID, limits } });
  });
  await page.route("**/api/study/turns/**", (route) => route.fulfill({ contentType: "text/event-stream", body: `id: 1\ndata: ${JSON.stringify(ANSWER)}\n\n` }));
  await page.route("**/me/learning-paths", (route) => {
    const ready = built();
    const path = { path_id: PATH, title: "مسار الشركة المؤسسية", status: "proposed", created_at: LATER };
    const old = { path_id: ID, title: "مسار قديم", status: "active", created_at: "2026-01-01T00:00:00" };
    return route.fulfill({ json: { enabled: true, current: null, proposal: null, history: [old], saved: ready ? [path] : [], building: !ready, ...home } });
  });
  await page.goto("/students/mastery-ai");
  await expect(page.locator("#study-input")).toBeVisible();
  return sent;
}

for (const width of [1440, 375]) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 850 } });

    test("the path is followed until it can be opened", async ({ page }) => {
      let ready = false;
      await open(page, { built: () => ready });
      await page.locator("#study-input").fill("ابنِ لي خطة تجمع أهدافي");
      await page.locator("#study-input").press("Enter");
      const building = page.getByRole("link", { name: /نبني مسارك الآن/ });
      await expect(building).toBeVisible();
      await expect(page.getByText(NOTE.text)).toBeVisible();
      await page.screenshot({ path: test.info().outputPath("building.png") });
      ready = true;
      const done = page.getByRole("link", { name: /مسار الشركة المؤسسية/ });
      await expect(done).toBeVisible({ timeout: 10_000 });
      await expect(done).toHaveAttribute("href", `/students/learning-path/${PATH}`);
      await page.screenshot({ path: test.info().outputPath("ready.png") });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });

    test("a long message is sent whole, and one over the limit is never cut", async ({ page }) => {
      const sent = await open(page);
      const input = page.locator("#study-input");
      const long = `أنا مؤسس شركة. ${"تفاصيل ".repeat(1000)}ماذا أتعلم؟`;
      await input.fill(`${long} ${"زيادة ".repeat(300)}`);
      await expect(page.getByText(/رسالتك أطول من الحد/)).toBeVisible();
      await expect(page.getByRole("button", { name: "إرسال", exact: true })).toBeDisabled();
      await input.press("Enter");
      await page.screenshot({ path: test.info().outputPath("too-long.png") });
      expect(sent).toEqual([]);
      await input.fill(long);
      await expect(page.getByText(/من 8,?000 حرف|من ٨٬٠٠٠ حرف/)).toBeVisible();
      await input.press("Enter");
      await expect.poll(() => sent).toEqual([long]);
    });
  });
}

test("a build that ended without a path says so, and an older path is not shown as its result", async ({ page }) => {
  await open(page, { home: { saved: [], building: false } });
  await page.locator("#study-input").fill("ابنِ لي خطة");
  await page.locator("#study-input").press("Enter");
  await expect(page.getByText(/لم يكتمل هذا المسار/)).toBeVisible();
  await expect(page.getByRole("link", { name: /مسار قديم/ })).toHaveCount(0);
});
