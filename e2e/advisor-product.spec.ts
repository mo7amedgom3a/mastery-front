import { expect, test, type Page } from "@playwright/test";

/**
 * The advisor asked from a product's own page, against a scripted stream: the block's questions carry
 * the product, a guest past the daily allowance signs in and gets the same question answered, and the
 * chat stays on its product until the visitor switches it. No model is involved; the pages are real.
 */

const id = "10000000-0000-4000-8000-000000000003";
const COURSE = process.env.E2E_COURSE_PATH ?? "/courses/1";
const OTHER = process.env.E2E_OTHER_PATH ?? "/courses/2";

type Body = { question: string; conversation_id: string | null; product?: { product_type: string; slug: string }; suggestion?: string };

/** Answers every question with its own text; the questions in `limited` get the guest limit while signed out. */
async function script(page: Page, { signedIn = false, limited = [] as string[] } = {}) {
  await page.route("**/api/b2c/advisor/suggestions*", (route) => route.fulfill({ json: { items: [] } }));
  let session = signedIn;
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({ json: { customer: session ? { customer_id: id, email: "test@example.test", full_name: "Test" } : null, refreshable: false } }),
  );
  const bodies: Body[] = [];
  await page.route("**/api/advisor/stream", async (route) => {
    const body = route.request().postDataJSON() as Body;
    bodies.push(body);
    if (!session && limited.includes(body.question)) {
      return route.fulfill({ status: 403, json: { detail: { code: "guest_limit", message: "Sign in" } } });
    }
    const answer = {
      conversation_id: id, message_id: null, answer: `إجابة: ${body.question}`, intent: "product_details", source: "llm", cached: false,
      products: [], follow_up_questions: [], clarification_needed: false, clarification: null, needs_analysis: null,
    };
    const frames = [{ type: "run_started", conversation_id: id }, { type: "final", answer }];
    return route.fulfill({ contentType: "text/event-stream", body: frames.map((frame) => `data: ${JSON.stringify(frame)}\n\n`).join("") });
  });
  return { bodies, signIn: () => (session = true) };
}

const block = (page: Page) => page.getByRole("region", { name: /^اسأل المستشار عن/ }).filter({ visible: true }).first();
const panel = (page: Page) => page.locator("#ma-advisor-panel");
const input = (page: Page) => page.locator("#ma-advisor-input");

async function type(page: Page, text: string) {
  await input(page).fill(text);
  await input(page).press("Enter");
}

test("a guest asks a suggested question from the page, with its product", async ({ page }) => {
  const { bodies } = await script(page);
  await page.goto(COURSE);
  await block(page).getByRole("button", { name: "ما المهارات التي سأكتسبها؟" }).click();

  await expect(panel(page)).toContainText("إجابة: ما المهارات التي سأكتسبها من هذه الدورة؟");
  expect(bodies[0]).toMatchObject({ suggestion: "skills", product: { product_type: "course" }, conversation_id: null });
  expect(bodies[0].product?.slug).toMatch(/^course-\d+$/);
  await expect(panel(page).getByText("عن:", { exact: true })).toBeVisible();
  // A guest is told what signing in adds; nothing is asked again by opening it.
  await panel(page).getByRole("button", { name: "سجّل دخولك لإجابات أدق عن محتوى البرنامج" }).click();
  await expect(page.getByRole("dialog", { name: "إجابات أدق بعد تسجيل الدخول" })).toBeVisible();
  await page.keyboard.press("Escape");
  expect(bodies).toHaveLength(1);
  // An answer without cards is not "no results".
  await expect(panel(page).getByText("لم أجد نتيجة مطابقة")).toHaveCount(0);
});

test("the field question is started for the visitor and sent once completed", async ({ page }) => {
  const { bodies } = await script(page);
  await page.goto(COURSE);
  await block(page).getByRole("button", { name: "هل تفيدني في مجالي؟" }).click();

  await expect(input(page)).toHaveValue("هل تفيدني إذا كنت أعمل في مجال ");
  await expect(input(page)).toBeFocused();
  await input(page).press("Enter");
  expect(bodies).toHaveLength(0);
  await page.keyboard.type("الرعاية الصحية");
  await page.keyboard.press("Enter");
  await expect(panel(page)).toContainText("إجابة: هل تفيدني إذا كنت أعمل في مجال الرعاية الصحية");
  expect(bodies[0].suggestion).toBeUndefined();
  expect(bodies[0].product?.product_type).toBe("course");
});

test("past the daily allowance a guest signs in and the same question is answered", async ({ page }) => {
  const question = "هل تفيد في السيارات؟";
  const { bodies, signIn } = await script(page, { limited: [question] });
  await page.goto(COURSE);
  await page.locator("#ma-advisor-launcher").click();
  await expect(panel(page).getByText("عن:", { exact: true })).toBeVisible();
  await type(page, question);

  const dialog = page.getByRole("dialog", { name: "سجّل دخولك لتكمل أسئلتك" });
  await expect(dialog).toContainText(question);
  await page.keyboard.press("Escape");
  await expect(panel(page).getByText("إجابة:")).toHaveCount(0);
  // The question waits in the panel, and survives a reload while the visitor signs in elsewhere.
  await expect(panel(page).getByRole("button", { name: "سجّل دخولك للإجابة على سؤالك" })).toBeVisible();
  signIn();
  await page.reload();
  await expect(panel(page)).toContainText(`إجابة: ${question}`);
  expect(bodies.at(-1)?.product).toEqual(bodies[0].product);
});

test("the chat keeps its product on another page until the visitor switches it", async ({ page }) => {
  const { bodies } = await script(page);
  await page.goto(COURSE);
  await page.locator("#ma-advisor-launcher").click();
  await expect(panel(page).getByText("عن:", { exact: true })).toBeVisible();
  await type(page, "سؤال أول");
  await expect(panel(page)).toContainText("إجابة: سؤال أول");

  await page.goto(OTHER);
  await expect(panel(page)).toBeVisible();
  await type(page, "سؤال ثان");
  await expect(panel(page)).toContainText("إجابة: سؤال ثان");
  expect(bodies[1].product).toEqual(bodies[0].product);
  expect(bodies[1].conversation_id).toBe(id);

  await panel(page).getByRole("button", { name: /^اسأل عن هذا البرنامج:/ }).click();
  await expect(panel(page).getByText(/^الحديث الآن عن:/)).toBeVisible();
  await expect(panel(page)).toContainText("إجابة: سؤال أول");
  await type(page, "سؤال ثالث");
  await expect(panel(page)).toContainText("إجابة: سؤال ثالث");
  expect(bodies[2].product).not.toEqual(bodies[0].product);
  expect(bodies[2].conversation_id).toBeNull();

  // Cleared: general questions carry no product, and a guest's typed one asks to sign in as before.
  await panel(page).getByRole("button", { name: "العودة إلى الأسئلة العامة" }).click();
  await type(page, "سؤال عام");
  await expect(page.getByRole("dialog", { name: "سجّل دخولك لنجيبك" })).toBeVisible();
  expect(bodies).toHaveLength(3);
});

test("on a phone the block sits in the hero, before the price, and the chat opens full screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await script(page);
  await page.goto(COURSE);
  await expect(block(page)).toBeVisible();
  const top = (selector: string) => page.locator(selector).filter({ visible: true }).first().evaluate((node) => node.getBoundingClientRect().top);
  expect(await top('[role="region"][aria-label^="اسأل المستشار عن"]')).toBeLessThan(await top("#purchase-top"));
  await block(page).getByRole("button", { name: "لمن تناسب؟" }).click();
  await expect(panel(page)).toContainText("إجابة: لمن تناسب هذه الدورة؟");
  expect(await panel(page).evaluate((node) => node.getBoundingClientRect().width)).toBe(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
