import { expect, test, type Page } from "@playwright/test";

/** The advisor asks everything it still needs in one form; one submit is answered with the recommendation. */
const SHOTS = process.env.FORM_SHOTS_DIR;
const id = "10000000-0000-4000-8000-000000000001";
const questions = [
  { slot: "goal", question: "أي مجال تريد أن تبدأ به؟", multiple: false, options: [
    { label: "التسويق المتكامل", recommended: true, reason: "الأقرب إلى خبرتك في المبيعات" }, { label: "المالية والمحاسبة" }, { label: "الذكاء الاصطناعي وتكنولوجيا المعلومات" }] },
  { slot: "current_situation", question: "ما مستواك الحالي؟", multiple: false, options: [{ label: "مبتدئ" }, { label: "متوسط" }] },
  { slot: "pain_points", question: "ما أبرز الصعوبات؟", multiple: true, options: [{ label: "ضيق الوقت" }, { label: "كثرة الخيارات" }] },
  { slot: "budget", question: "كم ميزانيتك بالدولار؟", multiple: false, options: [{ label: "أقل من 100 دولار" }, { label: "أكثر من 100 دولار" }] },
];
const analysis = {
  status: "complete", customer_type: "individual", question_count: 4, needs_summary: "", pain_points: ["ضيق الوقت"], reported_gaps: [],
  skills_to_assess: [], possible_non_training_causes: [], recommended_actions: ["ابدأ بأساسيات التسويق"], product_matches: [], success_measures: [], uncertainties: [],
};

function reply(body: Record<string, unknown>) {
  const base = { conversation_id: id, message_id: null, cached: false, products: [], follow_up_questions: [], clarification_needed: false, clarification: null, needs_analysis: null };
  if (body.answers || body.analysis_action) return { ...base, answer: "هذه خطتك بناءً على إجاباتك.", intent: "study_plan", source: "llm", mode: "reasoning", needs_analysis: analysis };
  if (String(body.question).includes("شهادة")) return { ...base, answer: "نعم، مع كل دورة شهادة رقمية.", intent: "faq", source: "llm", mode: "fast" };
  const intro = "فهمت أنك تريد تطوير نفسك، وهذه الأسئلة تكمل الصورة.";
  return {
    ...base, answer: [intro, ...questions.map((item, index) => `${index + 1}. ${item.question}`)].join("\n"), intent: "study_plan", source: "clarification", mode: "reasoning",
    clarification_needed: true, needs_analysis: { ...analysis, status: "discovering" },
    clarification: { question: questions[0].question, options: questions[0].options.map((item) => item.label), slots: ["goal"], allow_free_text: true, intro, questions },
  };
}

async function prepare(page: Page, { failFirstSubmit = false } = {}) {
  const requests: Record<string, unknown>[] = [];
  let fail = failFirstSubmit;
  await page.route("**/api/advisor/stream", async (route) => {
    const body = route.request().postDataJSON();
    requests.push(body);
    const broken = fail && body.answers;
    if (broken) fail = false;
    const events = [{ type: "run_started", conversation_id: id }, broken ? { type: "error", message: "x" } : { type: "final", answer: reply(body) }];
    await route.fulfill({ contentType: "text/event-stream", body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("") });
  });
  await page.route("**/api/b2c/advisor/capabilities*", (route) => route.abort());
  await page.route("**/api/b2c/advisor/suggestions*", (route) => route.fulfill({ json: { items: [] } }));
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { customer: { customer_id: id, email: "test@example.test", full_name: "Test" }, refreshable: false } }));
  await page.goto("/");
  await page.locator("#ma-advisor-launcher").click();
  await say(page, "أريد أن أطور نفسي");
  return requests;
}

async function say(page: Page, text: string) {
  await page.locator("#ma-advisor-input").fill(text);
  await page.locator("#ma-advisor-input").press("Enter");
}

const formOf = (page: Page) => page.getByRole("form", { name: "أسئلة لتحديد احتياجك" });

test("all questions come together, with a recommended option, an own answer and one submit", async ({ page }) => {
  const requests = await prepare(page);
  const form = formOf(page);
  await expect(form.getByRole("group")).toHaveCount(4);
  // The questions are in the form only, not repeated as text, and the old "question 1 of 5" line is gone.
  await expect(page.getByText("1. أي مجال تريد أن تبدأ به؟")).toHaveCount(1);
  await expect(page.getByText("من 5 كحد أقصى")).toHaveCount(0);
  await expect(form.getByText("موصى به")).toHaveCount(1);
  await expect(form.getByText("الأقرب إلى خبرتك في المبيعات")).toBeVisible();
  const submit = form.getByRole("button", { name: "أرسل الإجابات" });
  await expect(submit).toBeDisabled();

  await form.getByRole("radio", { name: /التسويق المتكامل/ }).check();
  await form.getByRole("checkbox", { name: "ضيق الوقت" }).check();
  await form.getByRole("checkbox", { name: "كثرة الخيارات" }).check();
  await form.getByRole("group", { name: /كم ميزانيتك/ }).getByRole("radio", { name: "إجابة أخرى" }).check();
  await form.getByRole("textbox", { name: /كم ميزانيتك/ }).fill("90 دولارًا شهريًا");
  await expect(form.getByText("أجبت عن 3 من 4")).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/advisor-desktop.png` });
  await submit.click();

  await expect(page.getByText("هذه خطتك بناءً على إجاباتك.")).toBeVisible();
  expect(requests).toHaveLength(2);
  expect(requests[1]).toMatchObject({ conversation_id: id, answers: [
    { slot: "goal", values: ["التسويق المتكامل"] }, { slot: "current_situation", values: [] },
    { slot: "pain_points", values: ["ضيق الوقت", "كثرة الخيارات"] }, { slot: "budget", values: ["90 دولارًا شهريًا"] }] });
  // The visitor's message reads as question and answer; the form is gone.
  await expect(page.getByText("كم ميزانيتك بالدولار؟ 90 دولارًا شهريًا")).toBeVisible();
  await expect(form).toHaveCount(0);
});

test("a picked answer can be changed and cleared", async ({ page }) => {
  await prepare(page);
  const group = formOf(page).getByRole("group", { name: /ما مستواك/ });
  await group.getByRole("radio", { name: "إجابة أخرى" }).check();
  await expect(group.getByRole("textbox")).toBeFocused();
  await group.getByRole("radio", { name: "متوسط" }).check();
  await expect(group.getByRole("textbox")).toHaveCount(0);
  await group.getByRole("button", { name: "امسح الإجابة" }).click();
  await expect(group.getByRole("radio", { name: "متوسط" })).not.toBeChecked();
  await expect(formOf(page).getByRole("button", { name: "أرسل الإجابات" })).toBeDisabled();
});

test("a question typed beside the form keeps it open", async ({ page }) => {
  await prepare(page);
  await formOf(page).getByRole("radio", { name: "مبتدئ" }).check();
  await say(page, "هل توجد شهادة");
  await expect(page.getByText("نعم، مع كل دورة شهادة رقمية.")).toBeVisible();
  await expect(formOf(page).getByRole("radio", { name: "مبتدئ" })).toBeChecked();
});

test("a failed submit is sent again with the same answers", async ({ page }) => {
  const requests = await prepare(page, { failFirstSubmit: true });
  await formOf(page).getByRole("radio", { name: "مبتدئ" }).check();
  await formOf(page).getByRole("button", { name: "أرسل الإجابات" }).click();
  await page.getByRole("button", { name: "أعد المحاولة" }).click();
  await expect(page.getByText("هذه خطتك بناءً على إجاباتك.")).toBeVisible();
  expect(requests[2]).toMatchObject({ conversation_id: id, answers: requests[1].answers });
});

test("the questions can be skipped for the recommendations", async ({ page }) => {
  const requests = await prepare(page);
  await formOf(page).getByRole("button", { name: "اعرض التوصيات الآن" }).click();
  await expect(page.getByText("هذه خطتك بناءً على إجاباتك.")).toBeVisible();
  expect(requests[1]).toMatchObject({ analysis_action: "recommend_now" });
  await expect(formOf(page)).toHaveCount(0);
});

test("mobile: the form fits the panel and works with the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepare(page);
  const form = formOf(page);
  await form.getByRole("radio", { name: /التسويق المتكامل/ }).focus();
  await page.keyboard.press("Space");
  await expect(form.getByRole("radio", { name: /التسويق المتكامل/ })).toBeChecked();
  for (const box of [await form.boundingBox(), ...(await Promise.all((await form.locator("label").all()).map((item) => item.boundingBox())))]) {
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  }
  if (SHOTS) {
    await form.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/advisor-mobile.png` });
  }
});

test("stream proxy rejects malformed answers", async ({ request }) => {
  for (const answers of ["x", [{ slot: "goal" }], [{ slot: "GOAL!", values: [] }], [{ slot: "goal", values: ["x".repeat(201)] }]]) {
    const response = await request.post("/api/advisor/stream", { headers: { "sec-fetch-site": "same-origin" }, data: { question: "help", answers } });
    expect(response.status()).toBe(400);
  }
});
