import { gunzipSync } from "node:zlib";

import { expect, test, type Page } from "@playwright/test";

/**
 * What PostHog is told about an AI chat and an error, read from the real SDK's requests (nothing leaves
 * the browser). Needs a server started with any NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN.
 */
const conversation = "10000000-0000-4000-8000-000000000003";
const QUESTION = "سؤال سري عن رقمي 0551234567";
type Sent = { event: string; properties: Record<string, unknown> };

async function record(page: Page) {
  const events: Sent[] = [];
  let raw = "";
  // The storefront never tracks automated browsers: this one says it is a person.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => false });
    Object.defineProperty(navigator, "userAgentData", { get: () => undefined });
  });
  await page.route("**/ingest/**", async (route) => {
    const request = route.request();
    const body = request.postDataBuffer();
    if (body && /\/ingest\/(e|batch|i\/v0\/e)\//.test(request.url())) {
      const text = body[0] === 0x1f ? gunzipSync(body).toString() : body.toString();
      raw += text;
      const parsed = JSON.parse(text) as Sent | Sent[] | { batch: Sent[] };
      events.push(...(Array.isArray(parsed) ? parsed : "batch" in parsed ? parsed.batch : [parsed]));
    }
    // The SDK's extra scripts (error capture) come from the installed package.
    const script = /\/ingest\/static\/(?:[\d.]+\/)?([\w-]+\.js)/.exec(request.url())?.[1];
    if (script) return route.fulfill({ path: `node_modules/posthog-js/dist/${script}` });
    return route.fulfill({ json: {} });
  });
  return { events, raw: () => raw, find: (name: string) => events.find((event) => event.event === name)?.properties };
}

test.setTimeout(50_000);
test.use({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" });

test("an advisor chat is counted without its text", async ({ page }) => {
  const sent = await record(page);
  await page.route("**/api/b2c/advisor/suggestions*", (route) => route.fulfill({ json: { items: [] } }));
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({ json: { customer: { customer_id: conversation, email: "test@example.test", full_name: "Test" }, refreshable: false } }),
  );
  await page.route("**/api/advisor/stream", (route) => {
    const answer = {
      conversation_id: conversation, message_id: null, answer: "إجابة خاصة", intent: "product_details", source: "llm", cached: false,
      products: [], follow_up_questions: [], clarification_needed: false, clarification: null, needs_analysis: null,
    };
    const frames = [{ type: "run_started", conversation_id: conversation }, { type: "final", answer }];
    return route.fulfill({ contentType: "text/event-stream", body: frames.map((frame) => `data: ${JSON.stringify(frame)}\n\n`).join("") });
  });
  await page.goto("/");
  // Next's dev badge sits over the launcher, so it is clicked from the page itself.
  await expect(async () => {
    await page.locator("#ma-advisor-launcher").evaluate((button: HTMLElement) => button.click());
    await expect(page.locator("#ma-advisor-input")).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await page.locator("#ma-advisor-input").fill(QUESTION);
  await page.locator("#ma-advisor-input").press("Enter");
  await expect(page.locator("#ma-advisor-panel")).toContainText("إجابة خاصة");

  await expect.poll(() => sent.find("ai_reply_received"), { timeout: 20_000 }).toMatchObject({ agent: "advisor", conversation_id: conversation, status: "done" });
  expect(sent.find("ai_message_sent")).toMatchObject({ agent: "advisor", conversation_id: conversation });
  expect(sent.find("ai_message_sent")?.$session_id).toBeTruthy();
  expect(sent.raw()).not.toContain("سؤال سري");
  expect(sent.raw()).not.toContain("إجابة خاصة");
});

test("an error reaches the visit's session without tokens", async ({ page }) => {
  const sent = await record(page);
  await page.goto("/?code=secret-code");
  await expect.poll(() => sent.find("$pageview"), { timeout: 20_000 }).toBeTruthy();
  await expect
    .poll(async () => {
      await page.evaluate(() => setTimeout(() => { throw new Error("failed for a.b@example.test"); }, 0));
      return sent.find("$exception");
    }, { timeout: 20_000, intervals: [1500] })
    .toBeTruthy();
  const error = sent.find("$exception");
  expect(error?.$session_id).toBeTruthy();
  expect(JSON.stringify(error)).toContain("failed for [email]");
  expect(String(error?.$current_url)).not.toContain("secret-code");
});
