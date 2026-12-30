import { expect, test, type Page } from "@playwright/test";

/** The path planner asks what is missing in one form, then builds. The API is mocked. */
const SHOTS = process.env.FORM_SHOTS_DIR;
const ID = "10000000-0000-4000-8000-000000000001";
const questions = [
  { slot: "current_level", question: "ما مستواك الحالي؟", multiple: false, options: [{ label: "مبتدئ" }, { label: "متوسط" }] },
  { slot: "weekly_hours", question: "كم ساعة أسبوعيًا يمكنك أن تتعلّم؟", multiple: false, options: [{ label: "من 3 إلى 6 ساعات", recommended: true, reason: "وقت يكفي للتقدّم بانتظام" }, { label: "أكثر من 6 ساعات" }] },
];
const text = "أجب عن هذه الأسئلة مرة واحدة لأبني مسارك:\n1. ما مستواك الحالي؟\n2. كم ساعة أسبوعيًا يمكنك أن تتعلّم؟";

async function open(page: Page, { saved = false } = {}) {
  const sent: string[] = [];
  await page.context().addCookies(["b2c_session", "b2c_access_token"].map((name) => ({ name, value: "1", url: test.info().project.use.baseURL! })));
  await page.route("**/api/b2c/**", (route) => route.fulfill({ status: 404, json: { detail: "mocked" } }));
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { customer: { customer_id: ID, email: "test@example.test", full_name: "Test" }, refreshable: false } }));
  await page.route("**/me/learning-paths", (route) => route.fulfill({ json: { enabled: true, current: null, proposal: null, history: [], saved: [], building: false } }));
  await page.route("**/me/learning-paths/conversation*", (route) => route.fulfill({ json: saved
    ? { session_id: ID, messages: [{ role: "student", text: "أريد أن أصبح مدير مبيعات" }, { role: "planner", kind: "ask", text, options: [], questions }], summary_version: 0, brief: null }
    : { session_id: null, messages: [], summary_version: 0, brief: null } }));
  await page.route("**/api/learning-path/stream", async (route) => {
    sent.push(route.request().postDataJSON().message);
    const reply = sent.length === 1 && !saved ? { kind: "ask", question: text, options: [], purpose: "other", questions } : { kind: "message", text: "جهّزت مسارك." };
    await route.fulfill({ contentType: "text/event-stream", body: `data: ${JSON.stringify({ type: "final", reply, path: null })}\n\n` });
  });
  await page.goto("/students/learning-path");
  await page.getByRole("button", { name: "تحدّث مع المخطِّط" }).click();
  return sent;
}

for (const saved of [false, true]) {
  test(`${saved ? "a restored conversation keeps its form" : "the questions come together"} and one message answers them`, async ({ page }) => {
    if (saved) await page.setViewportSize({ width: 390, height: 844 });
    const sent = await open(page, { saved });
    if (!saved) {
      await page.locator("#planner-chat-input").fill("أريد أن أصبح مدير مبيعات");
      await page.locator("#planner-chat-input").press("Enter");
    }
    const form = page.getByRole("form", { name: "أسئلة لتحديد احتياجك" });
    await expect(form.getByRole("group")).toHaveCount(2);
    await expect(page.getByText("أجب عن هذه الأسئلة مرة واحدة لأبني مسارك:")).toBeVisible();
    await form.getByRole("radio", { name: "مبتدئ" }).check();
    await form.getByRole("group", { name: /كم ساعة/ }).getByRole("radio", { name: "إجابة أخرى" }).check();
    await form.getByRole("textbox").fill("ساعتان يوم الجمعة");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/planner-${saved ? "mobile" : "desktop"}.png`, fullPage: true });
    await form.getByRole("button", { name: "أرسل الإجابات" }).click();
    await expect(page.getByText("جهّزت مسارك.")).toBeVisible();
    expect(sent.at(-1)).toBe("ما مستواك الحالي؟ مبتدئ\nكم ساعة أسبوعيًا يمكنك أن تتعلّم؟ ساعتان يوم الجمعة");
    await expect(form).toHaveCount(0);
  });
}
