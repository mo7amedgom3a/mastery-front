import { expect, test, type Page } from "@playwright/test";

import { customerApi, signInCustomer } from "./support";

/**
 * The learning-path builder against the running dev stack (:3000 + backend :8000), as the QA customer:
 * hub → path detail (list, map, step details) → builder (untick, undo, remove, add from the library)
 * → start the path free → edit the active path as a draft → keep the current one.
 *
 * Needs a proposed path of the QA customer with at least two stages and four priced courses (no model
 * is called). Pass its id:
 *
 *   RUN_LP_BUILDER=1 LP_E2E_PATH_ID=<uuid> QA_ADMIN_EMAIL=… QA_CUSTOMER_EMAIL=… QA_LOGIN_KEY=… \
 *     npx playwright test e2e/learning-path-builder.spec.ts
 *
 * Set LP_SHOTS_DIR to keep a screenshot of each screen.
 */

const PATH_ID = process.env.LP_E2E_PATH_ID ?? "";
const SHOTS = process.env.LP_SHOTS_DIR;

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

/** The one total on the page, from the cost block («الإجمالي»). */
async function total(page: Page): Promise<string> {
  const row = page.getByRole("complementary").locator("dl div").filter({ hasText: "الإجمالي" }).first();
  return ((await row.locator("dd").textContent()) ?? "").trim();
}

test("build, edit and keep a learning path", async ({ page, baseURL }) => {
  test.skip(!process.env.RUN_LP_BUILDER || !PATH_ID, "set RUN_LP_BUILDER=1 and LP_E2E_PATH_ID");
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await signInCustomer(page.context(), baseURL ?? "http://localhost:3000");

  // Hub: the path is a suggestion with one way in.
  await page.goto("/students/learning-path");
  await expect(page.getByRole("tab", { name: /مقترحات/ })).toBeVisible();
  await expect(page.getByText("مسار نشط واحد في كل مرة")).toBeVisible();
  await shot(page, "01-hub");

  // Detail: one status, progress as words, the why panel open on the first visit, one total.
  await page.goto(`/students/learning-path/${PATH_ID}`);
  await expect(page.getByRole("button", { name: "ابدأ المسار مجانًا" })).toBeVisible();
  await expect(page.getByRole("button", { name: "لماذا صممنا هذا المسار لك؟" })).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("navigation", { name: "مراحل المسار" })).toBeVisible();
  const startTotal = await total(page);
  expect(startTotal).not.toBe("");
  await shot(page, "02-detail");

  await page.getByRole("button", { name: "عرض التفاصيل" }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog").getByText("السعر")).toBeVisible();
  await shot(page, "03-step-sheet");
  await page.keyboard.press("Escape");

  // The map: stages as frames, steps as cards; a card opens its details.
  await page.getByRole("tab", { name: "الخريطة" }).click();
  await expect(page.getByText("المرحلة ١").or(page.getByText("المرحلة 1")).first()).toBeVisible();
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(800);
  await shot(page, "04-map");
  await page.getByRole("tab", { name: "القائمة" }).click();

  // Builder: untick a course → the total drops; undo brings it back.
  await page.getByRole("link", { name: "خصّص المسار" }).click();
  await page.waitForURL(`**/learning-path/${PATH_ID}/edit`);
  const ticks = page.getByRole("checkbox", { name: /اعتمد هذه الدورة في المسار/ });
  await expect(ticks.first()).toBeChecked();
  await ticks.nth(1).uncheck();
  await expect(page.getByText(/إلغاء اعتماد/)).toBeVisible();
  await expect.poll(() => total(page)).not.toBe(startTotal);
  const unticked = await total(page);
  await shot(page, "05-untick");
  await page.getByRole("button", { name: "تراجع" }).click();
  await expect(ticks.nth(1)).toBeChecked();
  // Undo counts the course again (the first edit also stores the path's discount, so compare with the unticked total).
  await expect.poll(() => total(page)).not.toBe(unticked);

  // Remove a course, then add one from the library at the start of stage 1.
  await page.getByRole("button", { name: "حذف" }).nth(2).click();
  await expect(page.getByText(/^حذف$/).or(page.getByText("حذف «")).first()).toBeVisible();
  await page.getByRole("button", { name: "أضف في بداية المرحلة" }).first().click();
  const picker = page.getByRole("dialog");
  await expect(picker.getByRole("button", { name: "أضف" }).first()).toBeVisible({ timeout: 20_000 });
  await shot(page, "06-library");
  await picker.getByRole("button", { name: "أضف" }).first().click();
  await expect(page.getByText(/إضافة «/)).toBeVisible();
  await shot(page, "07-after-edits");

  // Start the path: free, and the path becomes the active one.
  await page.getByRole("button", { name: "ابدأ المسار مجانًا" }).first().click();
  await page.waitForURL(`**/learning-path/${PATH_ID}`);
  await expect(page.getByRole("button", { name: "تعديل المسار" })).toBeVisible();
  await expect(page.getByText(/من \d+ خطوات|من [٠-٩]+ خطوات/).first()).toBeVisible();
  await shot(page, "08-active");

  // Editing the active path makes a draft; «إبقاء الحالي» throws it away and returns to the active path.
  await page.getByRole("button", { name: "تعديل المسار" }).click();
  await page.waitForURL(/\/learning-path\/[0-9a-f-]+\/edit$/);
  expect(page.url()).not.toContain(PATH_ID);
  await expect(page.getByRole("button", { name: "استبدال المسار الحالي" })).toBeVisible();
  await expect(page.getByRole("button", { name: "حفظ كمسار جديد" })).toBeVisible();
  await page.getByRole("checkbox", { name: /اعتمد هذه الدورة في المسار/ }).last().uncheck();
  await expect(page.getByText(/إلغاء اعتماد/)).toBeVisible();
  await shot(page, "09-draft");
  await page.getByRole("button", { name: /إبقاء الحالي/ }).click();
  await page.waitForURL(`**/learning-path/${PATH_ID}`);

  // Phones: one column with the sticky summary bar.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.locator(".fixed.inset-x-0.bottom-0")).toBeVisible();
  await shot(page, "10-mobile");

  expect(errors.filter((text) => !/Download the React DevTools|favicon/.test(text))).toEqual([]);
});

test.afterAll(async () => {
  // Leave the path archived so the next run starts from a fresh seed.
  if (!PATH_ID || !process.env.RUN_LP_BUILDER) return;
  const api = await customerApi();
  await api.post(`/api/v1/me/learning-paths/${PATH_ID}/archive`);
  await api.dispose();
});

/**
 * The same pages with a real model (whatever LEARNING_PATHS_MODEL_AGENT the backend runs, e.g.
 * deepseek/deepseek-v4.1-flash on OpenRouter): the wizard builds a path, then the AI box adds a course
 * between steps 1 and 2 of stage 1; the preview is applied and the backend shows the new step there.
 *
 *   RUN_LP_AI=1 QA_ADMIN_EMAIL=… QA_CUSTOMER_EMAIL=… QA_LOGIN_KEY=… npx playwright test e2e/learning-path-builder.spec.ts -g "real model"
 */
test.describe("real model", () => {
  test.skip(!process.env.RUN_LP_AI, "set RUN_LP_AI=1 to call the planner's model");
  test.setTimeout(600_000);
  let builtPathId: string | null = null;

  test("wizard builds a path, the AI inserts a course between steps 1 and 2", async ({ page, baseURL }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await signInCustomer(page.context(), baseURL ?? "http://localhost:3000");
    const api = await customerApi();

    // Wizard: goal → time and budget → review → build (the planner may ask a question first).
    await page.goto("/students/learning-path/new");
    await page.getByLabel("هدفك").fill("أريد أن أصبح مدير مبيعات خلال سنة، وأحتاج مهارات التفاوض وإدارة الفريق");
    await page.getByRole("button", { name: "التالي" }).click();
    await page.getByRole("button", { name: "5 ساعات" }).or(page.getByRole("button", { name: "٥ ساعات" })).first().click();
    await page.getByRole("button", { name: "$250" }).click();
    await page.getByRole("button", { name: "التالي" }).click();
    await page.getByRole("button", { name: "ابنِ مساري" }).click();
    const ready = page.getByRole("heading", { name: /مسارك جاهز|قارن واختر مسارك/ });
    const question = page.locator("#lp-wizard-answer");
    for (let turn = 0; turn < 4; turn += 1) {
      await expect(ready.or(question).first()).toBeVisible({ timeout: 240_000 });
      if (await ready.isVisible()) break;
      await question.fill("ابنِ المسار الآن بما تعرفه.");
      await page.getByRole("button", { name: "أرسل" }).click();
      await expect(question).toBeHidden({ timeout: 10_000 });
    }
    await expect(ready).toBeVisible({ timeout: 240_000 });
    if (SHOTS) await shot(page, "ai-01-wizard-ready");

    await page.getByRole("link", { name: "افتح المسار" }).first().click();
    await page.waitForURL(/\/learning-path\/[0-9a-f-]{36}$/);
    builtPathId = page.url().split("/").pop() ?? null;
    expect(builtPathId).toBeTruthy();
    type Step = { step_id: string; position: number; phase: number; kind: string; title: string; product_id: string | null; source: string };
    const before = (await (await api.get(`/api/v1/me/learning-paths/${builtPathId}`)).json()) as { steps: Step[]; phases: unknown[] };
    const stage1 = before.steps.filter((step) => step.phase === Math.min(...before.steps.map((s) => s.phase))).sort((a, b) => a.position - b.position);
    expect(stage1.length, "stage 1 needs two steps to insert between").toBeGreaterThanOrEqual(2);

    // Builder: ask the AI for a precise insert; nothing changes until the preview is applied.
    await page.getByRole("link", { name: "خصّص المسار" }).click();
    await page.waitForURL(/\/edit$/);
    await page.locator("#lp-ai-edit-input").fill("أضف دورة بين الدورة ١ و٢ في المرحلة ١");
    await page.getByRole("button", { name: "أرسل" }).click();
    const apply = page.getByRole("button", { name: "طبّق التعديل" });
    // Only the AI box's own answer: a preview to apply, or a reply/question/error in its text line.
    const box = page.locator('section[aria-labelledby="lp-ai-edit"]');
    const said = box.getByRole("alert").or(box.getByRole("status"));
    await expect(apply.or(said).first()).toBeVisible({ timeout: 240_000 });
    if (SHOTS) await shot(page, "ai-02-preview");
    if (!(await apply.isVisible())) {
      const reply = await said.first().textContent({ timeout: 2_000 }).catch(() => "");
      throw new Error(`the planner did not propose an edit: ${reply}`);
    }
    await expect(page.getByText(/^إضافة$/).first()).toBeVisible();
    const unchanged = (await (await api.get(`/api/v1/me/learning-paths/${builtPathId}`)).json()) as { steps: Step[] };
    expect(unchanged.steps.length, "the preview must not save anything").toBe(before.steps.length);

    await apply.click();
    await expect(page.getByRole("button", { name: "تراجع" }).or(page.getByText(/إضافة «/)).first()).toBeVisible({ timeout: 30_000 });
    if (SHOTS) await shot(page, "ai-03-applied");

    // The new step sits between the first two steps of stage 1, marked as the AI's edit.
    const after = (await (await api.get(`/api/v1/me/learning-paths/${builtPathId}`)).json()) as { steps: Step[] };
    expect(after.steps.length).toBe(before.steps.length + 1);
    const added = after.steps.find((step) => !before.steps.some((old) => old.step_id === step.step_id));
    expect(added?.source).toBe("agent_edit");
    const first = after.steps.find((step) => step.step_id === stage1[0].step_id);
    const second = after.steps.find((step) => step.step_id === stage1[1].step_id);
    expect(added && first && second).toBeTruthy();
    expect(added!.phase).toBe(first!.phase);
    expect(added!.position).toBe(first!.position + 1);
    expect(second!.position).toBe(added!.position + 1);
    console.log(`AI inserted «${added!.title}» between «${first!.title}» and «${second!.title}»`);
    expect(errors).toEqual([]);
    await api.dispose();
  });

  test.afterAll(async () => {
    if (!builtPathId) return;
    const api = await customerApi();
    await api.post(`/api/v1/me/learning-paths/${builtPathId}/archive`);
    await api.dispose();
  });
});
