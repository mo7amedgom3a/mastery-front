import { expect, test, type Page } from "@playwright/test";

import { customerApi, json, signInCustomer } from "./support";

const FETCHED_AT = "2026-11-09T08:25:50Z";
const COURSE_IMAGE = "https://s3.eu-west-1.amazonaws.com/course.emasteryacademy.com/7la124xvy2nxvjdfuzcyeqpdzi2fakcnmwjc1xymzrb7bq6x5s.png";

const SUMMARY = { bookmarks: 5, quizzes: 4, certificates: 2, assignments: 1, fetched_at: FETCHED_AT, cached: false };

const COURSES = {
  items: [
    {
      lms_course_id: 169,
      title: "قوانين التسويق",
      trainer: "ثابت حجازي",
      image_url: COURSE_IMAGE,
      course_link: "Mkt-Laws",
      course_kind: "recorded",
      course_type: null,
      progress_percent: 40,
      status: "in_progress",
      authorized: true,
      is_expired: false,
      started_at: "2026-09-01T00:00:00",
      expires_at: "2027-09-01T00:00:00",
      days_left: null,
      has_before_quiz: false,
      assignment_name: null,
      duration_seconds: 1928,
      product_id: null,
      product_slug: null,
      entitlement_id: null,
      last_activity_at: "2026-11-02T10:00:00Z",
    },
  ],
  page: 1,
  page_size: 50,
  total_pages: 1,
  fetched_at: FETCHED_AT,
  cached: false,
};

const QUIZZES = {
  items: [
    {
      lms_course_id: 169,
      course_title: "قوانين التسويق",
      course_image_url: COURSE_IMAGE,
      quiz_title: "اختبار الوحدة الأولى",
      passed: true,
      score: 18,
      max_score: 20,
      score_percent: 90,
      product_slug: null,
      entitlement_id: null,
    },
  ],
  total: 1,
  fetched_at: FETCHED_AT,
  cached: false,
};

const ENTITLEMENTS = {
  items: [
    {
      entitlement_id: "11111111-1111-4111-8111-111111111111",
      customer_id: "22222222-2222-4222-8222-222222222222",
      product_id: "33333333-3333-4333-8333-333333333333",
      product_type: "bundle",
      product_slug: "ai-data-career-bundle",
      product_title: "الذكاء الاصطناعي وتحليل البيانات",
      source_type: "order",
      source_id: "44444444-4444-4444-8444-444444444444",
      status: "active",
      starts_at: "2026-09-01T00:00:00Z",
      expires_at: null,
      created_at: "2026-09-01T00:00:00Z",
      fulfillment_status: "fulfilled",
      suspended_remaining_days: null,
      product_status: "published",
      progress_pct: 20,
      last_activity_at: "2026-11-02T10:00:00Z",
    },
    {
      entitlement_id: "55555555-5555-4555-8555-555555555555",
      customer_id: "22222222-2222-4222-8222-222222222222",
      product_id: "66666666-6666-4666-8666-666666666666",
      product_type: "package",
      product_slug: "package-2",
      product_title: "باقة التنمية الذاتية",
      source_type: "order",
      source_id: "77777777-7777-4777-8777-777777777777",
      status: "active",
      starts_at: "2026-09-01T00:00:00Z",
      expires_at: "2027-09-01T00:00:00Z",
      created_at: "2026-09-01T00:00:00Z",
      fulfillment_status: "fulfilled",
      suspended_remaining_days: null,
      product_status: "published",
      progress_pct: 40,
      last_activity_at: "2026-11-02T10:00:00Z",
    },
  ],
  total: 2,
  limit: 100,
  offset: 0,
};


const FILTER_PROGRAM_ID = "88888888-8888-4888-8888-888888888888";

function accessItem(overrides: Record<string, unknown>) {
  return {
    customer_id: "22222222-2222-4222-8222-222222222222",
    source_type: "order",
    source_id: "44444444-4444-4444-8444-444444444444",
    status: "active",
    starts_at: "2026-09-01T00:00:00Z",
    expires_at: "2027-09-01T00:00:00Z",
    created_at: "2026-09-01T00:00:00Z",
    fulfillment_status: "fulfilled",
    suspended_remaining_days: null,
    product_status: "published",
    progress_pct: 10,
    last_activity_at: null,
    category_id: null,
    category_name: null,
    program_ids: [],
    ...overrides,
  };
}

const FILTER_ENTITLEMENTS = {
  items: [
    accessItem({
      entitlement_id: "90000000-0000-4000-8000-000000000001",
      product_id: FILTER_PROGRAM_ID,
      product_slug: "test-program",
      product_title: "باقة الاختبار",
      product_type: "package",
      program_ids: [FILTER_PROGRAM_ID],
      category_id: "aaaa0000-0000-4000-8000-000000000001",
      category_name: "التطوير",
    }),
    accessItem({
      entitlement_id: "90000000-0000-4000-8000-000000000002",
      product_id: "90000000-0000-4000-8000-000000000102",
      product_slug: "test-course-a",
      product_title: "دورة القراءة السريعة",
      product_type: "course",
      program_ids: [FILTER_PROGRAM_ID],
      category_id: "aaaa0000-0000-4000-8000-000000000001",
      category_name: "التطوير",
    }),
    accessItem({
      entitlement_id: "90000000-0000-4000-8000-000000000003",
      product_id: "90000000-0000-4000-8000-000000000103",
      product_slug: "test-course-b",
      product_title: "مهارات العرض والتقديم",
      product_type: "course",
      program_ids: [FILTER_PROGRAM_ID],
      category_id: "aaaa0000-0000-4000-8000-000000000001",
      category_name: "التطوير",
    }),
    accessItem({
      entitlement_id: "90000000-0000-4000-8000-000000000004",
      product_id: "90000000-0000-4000-8000-000000000104",
      product_slug: "test-course-c",
      product_title: "أساسيات التسويق",
      product_type: "course",
      category_id: "aaaa0000-0000-4000-8000-000000000002",
      category_name: "التسويق",
    }),
  ],
  total: 4,
  limit: 100,
  offset: 0,
};

async function mockLms(page: Page): Promise<void> {
  await page.route("**/api/b2c/me/lms/summary", (route) => route.fulfill({ json: SUMMARY }));
  await page.route("**/api/b2c/me/lms/courses**", (route) => route.fulfill({ json: COURSES }));
  await page.route("**/api/b2c/me/lms/quizzes", (route) => route.fulfill({ json: QUIZZES }));
}

/**
 * The QA customer has no completed profile, so the home gate needs its onboarding skip. The LMS
 * calls themselves are intercepted so these tests don't depend on the legacy token's live state.
 */
async function skipOnboarding(context: Parameters<typeof signInCustomer>[0], baseURL: string): Promise<void> {
  const api = await customerApi();
  const me = await json<{ customer_id: string }>(await api.get("/api/v1/me"));
  await api.dispose();
  await context.addInitScript((customerId) => {
    try {
      localStorage.setItem(`mastery:onboarding-skipped:${customerId}`, "1");
    } catch {
      // Storage blocked: the redirect is harmless for these checks.
    }
  }, me.customer_id);
  await signInCustomer(context, baseURL);
}

test("the dashboard renders live LMS courses and quizzes", async ({ page, context, baseURL }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await mockLms(page);
  await skipOnboarding(context, baseURL!);

  await page.goto("/students");
  await expect(page.getByRole("heading", { name: "اختباراتك" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "تقدّم التعلّم" })).toBeVisible();
  await expect(page.getByText("قوانين التسويق").first()).toBeVisible();
  await expect(page.getByText("اختبار الوحدة الأولى").first()).toBeVisible();
  await expect(page.getByText("بيانات تجريبية", { exact: true })).toHaveCount(0);
  // The hero card and the "قيد التعلّم" list both show the course cover the LMS returned.
  const covers = page.locator('img[src*="course.emasteryacademy.com"]');
  await expect(covers.first()).toBeVisible();
  expect(await covers.count()).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test("bundle and package cards open their contents instead of the LMS", async ({ page, context, baseURL }) => {
  await page.route("**/api/b2c/me/entitlements**", (route) => route.fulfill({ json: ENTITLEMENTS }));
  await page.route("**/api/b2c/me/lms/courses**", (route) => route.fulfill({ json: { ...COURSES, items: [] } }));
  await signInCustomer(context, baseURL!);

  await page.goto("/students/access");
  const details = page.getByRole("link", { name: /^عرض التفاصيل/ });
  await expect(details).toHaveCount(2);
  await expect(page.locator('a[href="/students/learning/bundle/ai-data-career-bundle"]')).toBeVisible();
  await expect(page.locator('a[href="/students/learning/package/2"]')).toBeVisible();
  await expect(page.getByRole("button", { name: /كمّل التعلّم/ })).toHaveCount(0);
});

test("the learning page filters by program, category and name", async ({ page, context, baseURL }) => {
  await page.route("**/api/b2c/me/entitlements**", (route) => route.fulfill({ json: FILTER_ENTITLEMENTS }));
  await page.route("**/api/b2c/me/lms/courses**", (route) => route.fulfill({ json: { ...COURSES, items: [] } }));
  await signInCustomer(context, baseURL!);

  await page.goto("/students/access");
  await expect(page.locator("article")).toHaveCount(4);

  const program = page.getByLabel("تصفية حسب البرنامج");
  await program.selectOption(FILTER_PROGRAM_ID);
  await expect(page.locator("article")).toHaveCount(3);
  await expect(page.getByText("عرض 3 من 4")).toBeVisible();

  await program.selectOption("");
  const category = page.getByLabel("تصفية حسب التصنيف");
  await category.selectOption("aaaa0000-0000-4000-8000-000000000002");
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.getByText("أساسيات التسويق")).toBeVisible();

  await category.selectOption("");
  await page.getByLabel("ابحث باسم الدورة أو البرنامج").fill("العرض");
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.getByText("مهارات العرض والتقديم")).toBeVisible();
});

test("a consultation card opens the student consultation page", async ({ page, context, baseURL }) => {
  const consultation = accessItem({
    entitlement_id: "90000000-0000-4000-8000-00000000000c",
    product_id: "90000000-0000-4000-8000-00000000010c",
    product_slug: "consultation-37",
    product_title: "استشارة في الاكسيل",
    product_type: "consultation",
    category_id: "aaaa0000-0000-4000-8000-000000000003",
    category_name: "الاستشارات",
  });
  await page.route("**/api/b2c/me/entitlements**", (route) =>
    route.fulfill({ json: { items: [consultation], total: 1, limit: 100, offset: 0 } }),
  );
  await page.route("**/api/b2c/me/lms/courses**", (route) => route.fulfill({ json: { ...COURSES, items: [] } }));
  await signInCustomer(context, baseURL!);

  await page.goto("/students/access");
  const cta = page.getByRole("link", { name: /عرض تفاصيل الاستشارة/ });
  await expect(cta).toHaveAttribute("href", "/students/consultations/37");
  await expect(page.getByRole("button", { name: /كمّل التعلّم/ })).toHaveCount(0);
});

test("the learning page loads every entitlement page, not just the first 100", async ({ page, context, baseURL }) => {
  const offsets: number[] = [];
  await page.route("**/api/b2c/me/entitlements**", (route) => {
    const url = new URL(route.request().url());
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const limit = Number(url.searchParams.get("limit") ?? 100);
    offsets.push(offset);
    const count = Math.max(0, Math.min(limit, 150 - offset));
    const items = Array.from({ length: count }, (_, index) =>
      accessItem({
        entitlement_id: `a0000000-0000-4000-8000-${String(offset + index).padStart(12, "0")}`,
        product_id: `b0000000-0000-4000-8000-${String(offset + index).padStart(12, "0")}`,
        product_slug: `test-course-${offset + index}`,
        product_title: `دورة رقم ${offset + index}`,
        product_type: "course",
      }),
    );
    return route.fulfill({ json: { items, total: 150, limit, offset } });
  });
  await page.route("**/api/b2c/me/lms/courses**", (route) => route.fulfill({ json: { ...COURSES, items: [] } }));
  await signInCustomer(context, baseURL!);

  await page.goto("/students/access");
  await expect(page.locator("article")).toHaveCount(150, { timeout: 15_000 });
  expect(new Set(offsets)).toEqual(new Set([0, 100]));
});

test("the exams page shows recorded LMS results", async ({ page, context, baseURL }) => {
  await mockLms(page);
  await signInCustomer(context, baseURL!);

  await page.goto("/students/exams");
  await expect(page).toHaveURL(/\/students\/exams$/);
  await expect(page.getByRole("heading", { name: "اختباراتي", level: 1 })).toBeVisible();
  await expect(page.getByText("اختبار الوحدة الأولى").first()).toBeVisible();
  await expect(page.getByText("ناجح").first()).toBeVisible();
  await expect(page.locator('nav[aria-label="حسابي"] a[aria-current="page"]')).toContainText("اختباراتي");
});

test("the learning-progress page shows live LMS courses and quick numbers", async ({ page, context, baseURL }) => {
  await mockLms(page);
  await signInCustomer(context, baseURL!);

  await page.goto("/students/progress");
  await expect(page).toHaveURL(/\/students\/progress$/);
  await expect(page.getByRole("heading", { name: "تقدّم التعلّم", level: 1 })).toBeVisible();
  await expect(page.getByText("قوانين التسويق").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "ملخّص سريع" })).toBeVisible();
  await expect(page.locator('img[src*="course.emasteryacademy.com"]').first()).toBeVisible();
  await expect(page.locator('nav[aria-label="حسابي"] a[aria-current="page"]')).toContainText("تقدّم التعلّم");
});

test("an LMS session that needs renewing points to continue learning, not sign-in", async ({
  page,
  context,
  baseURL,
}) => {
  await page.route("**/api/b2c/me/lms/summary", (route) => route.fulfill({ json: SUMMARY }));
  await page.route("**/api/b2c/me/lms/courses**", (route) => route.fulfill({ json: COURSES }));
  await page.route("**/api/b2c/me/lms/quizzes", (route) =>
    route.fulfill({
      status: 409,
      json: { detail: { code: "lms_reauth_required", message: "LMS session expired" } },
    }),
  );
  await signInCustomer(context, baseURL!);

  await page.goto("/students/exams");
  // After a launch the LMS owns the session; opening a program renews it, signing in again does not.
  await expect(page.getByText("بيانات منصة التعلّم بحاجة إلى تحديث")).toBeVisible();
  await expect(page.getByRole("link", { name: "انتقل إلى تعلّمي" })).toHaveAttribute("href", "/students/access");
  await expect(page.getByRole("link", { name: "تسجيل الدخول" })).toHaveCount(0);
});

test("dashboard search finds programs, pages, sections and labs without leaving the page", async ({ page, context, baseURL }) => {
  await mockLms(page);
  await signInCustomer(context, baseURL!);
  await page.goto("/students/progress");
  const trigger = page.getByRole("button", { name: /ابحث في لوحتك/ });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "ابحث في لوحة الطالب" });
  const input = dialog.getByRole("searchbox");
  await expect(input).toBeFocused();
  await page.screenshot({ path: test.info().outputPath("student-search-desktop.png") });
  await input.fill("قوانين التسويق");
  await expect(dialog.getByText("قوانين التسويق", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/students\/progress$/);
  await input.fill("المختبرات");
  await expect(dialog.getByRole("link", { name: "المختبرات العملية التعلّم", exact: true })).toBeVisible();
  await input.fill("الشارات");
  await expect(dialog.getByRole("link", { name: /ملفك المهاري والشارات/ })).toHaveAttribute("href", "/students#labs-skills-title");
  await input.fill("الاعتراضات الستة");
  await expect(dialog.getByRole("link", { name: /مختبر الاعتراضات الستة/ })).toHaveAttribute("href", "/labs/objections-six-types");
  await input.fill("zzzz-no-match");
  await expect(dialog.getByText(/لا توجد نتائج/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Control+k");
  await expect(dialog).toBeVisible();
  await input.fill("اختباراتي");
  await dialog.getByRole("link", { name: /اختباراتي/ }).click();
  await expect(page).toHaveURL(/\/students\/exams$/);
  await expect(dialog).toHaveCount(0);
});

test("empty dashboard panels provide discovery actions and visible section links", async ({ page, context, baseURL }) => {
  await mockLms(page);
  await page.route("**/api/b2c/me/lms/courses**", (route) => route.fulfill({ json: { ...COURSES, items: [] } }));
  await page.route("**/api/b2c/me/lms/quizzes", (route) => route.fulfill({ json: { ...QUIZZES, items: [], total: 0 } }));
  await page.route("**/api/b2c/me/products**", (route) => route.fulfill({ json: { items: [], total: 0, limit: 100, offset: 0 } }));
  await skipOnboarding(context, baseURL!);
  await page.goto("/students");
  await expect(page.getByRole("link", { name: "اكتشف الدورات", exact: true })).toHaveAttribute("href", "/search?type=course");
  await expect(page.getByRole("link", { name: "اكتشف المختبرات", exact: true })).toHaveAttribute("href", "/labs");
  await expect(page.getByRole("link", { name: "انتقل إلى تعلّمي", exact: true })).toBeVisible();
  const action = page.getByRole("link", { name: "كل البرامج", exact: true });
  await expect(action).toHaveCSS("border-top-width", "1px");
  await expect(action).toHaveAttribute("href", "/students/access");
});

test("mobile dashboard search fits the viewport and has one way in", async ({ page, context, baseURL }) => {
  await mockLms(page);
  await signInCustomer(context, baseURL!);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/students/progress");
  await page.getByRole("button", { name: "البحث في لوحة الطالب", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "ابحث في لوحة الطالب" });
  await expect(dialog).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("student-search-mobile.png") });
  const bounds = await dialog.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  await dialog.getByRole("button", { name: "إغلاق البحث" }).click();
  await page.getByRole("button", { name: "فتح القائمة" }).click();
  await expect(page.getByRole("button", { name: /ابحث أو انتقل/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "البحث في لوحة الطالب", exact: true }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("searchbox").fill("اختباراتي");
  await dialog.getByRole("link", { name: /اختباراتي/ }).click();
  await expect(page).toHaveURL(/\/students\/exams$/);
  expect(await page.locator("body").evaluate((body) => body.style.overflow)).not.toBe("hidden");
});

const LMS_LAUNCH_URL = "https://lms.emasteryacademy.com/__launch?to=%2Fcourse%2F169";
const COURSE_ENTITLEMENT_ID = "90000000-0000-4000-8000-0000000000aa";
const COURSE_ACCESS = accessItem({
  entitlement_id: COURSE_ENTITLEMENT_ID,
  product_id: "90000000-0000-4000-8000-0000000001aa",
  product_slug: "marketing-laws",
  product_title: "قوانين التسويق",
  product_type: "course",
});

test("the LMS's return path opens the learning page", async ({ page, context, baseURL }) => {
  await page.route("**/api/b2c/me/lms/courses**", (route) => route.fulfill({ json: { ...COURSES, items: [] } }));
  await signInCustomer(context, baseURL!);

  await page.goto("/students/learning");
  await expect(page).toHaveURL(/\/students\/access$/);
  await expect(page.getByRole("heading", { name: "تعلّمي", level: 1 })).toBeVisible();
});

test("continue learning follows the LMS hand-off", async ({ page, context, baseURL }) => {
  await page.route("**/api/b2c/me/entitlements**", (route) =>
    route.fulfill({ json: { items: [COURSE_ACCESS], total: 1, limit: 100, offset: 0 } }),
  );
  await page.route("**/api/b2c/me/lms/courses**", (route) => route.fulfill({ json: { ...COURSES, items: [] } }));
  let sent: unknown;
  await page.route("**/api/lms/launch", async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ json: { mode: "cookie", redirectUrl: LMS_LAUNCH_URL } });
  });
  await page.route("https://lms.emasteryacademy.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>LMS</title>" }),
  );
  await signInCustomer(context, baseURL!);

  await page.goto("/students/access");
  await page.getByRole("button", { name: /كمّل التعلّم/ }).first().click();
  await page.waitForURL(LMS_LAUNCH_URL);
  expect(sent).toEqual({ entitlementId: COURSE_ENTITLEMENT_ID });
});

test("signing out also clears the LMS session", async ({ page, context, baseURL }) => {
  const lmsLogout = "https://lms.emasteryacademy.com/__logout?to=https%3A%2F%2Flanding.emasteryacademy.com%2F";
  await mockLms(page);
  // Off the shared domain the route returns no LMS URL; this checks what the page does with one.
  await page.route("**/api/auth/logout", (route) => route.fulfill({ json: { lmsLogoutUrl: lmsLogout } }));
  await page.route("https://lms.emasteryacademy.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>LMS</title>" }),
  );
  await skipOnboarding(context, baseURL!);

  await page.goto("/students");
  await page.getByRole("button", { name: /^حسابي:/ }).click();
  await page.getByRole("button", { name: "تسجيل الخروج" }).click();
  await page.waitForURL(lmsLogout);
});

const LMS_ENROLLMENTS = {
  items: [
    {
      lms_course_id: 258,
      title: "أنماط الشخصية MBTI",
      image_url: COURSE_IMAGE,
      trainer: "أ. عماد أديب",
      is_diploma: false,
      enrolled_at: "2025-10-01T00:00:00",
      expires_at: null,
      entitlement_id: null,
      product_slug: null,
    },
  ],
  total: 1,
};

test("courses the LMS enrolled the student in are listed and open without a purchase", async ({
  page,
  context,
  baseURL,
}) => {
  await page.route("**/api/b2c/me/entitlements**", (route) =>
    route.fulfill({ json: { items: [], total: 0, limit: 100, offset: 0 } }),
  );
  await page.route("**/api/b2c/me/lms/courses**", (route) => route.fulfill({ json: { ...COURSES, items: [] } }));
  await page.route("**/api/b2c/me/lms/enrollments", (route) => route.fulfill({ json: LMS_ENROLLMENTS }));
  let sent: unknown;
  await page.route("**/api/lms/launch", async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ json: { mode: "cookie", redirectUrl: "https://lms.emasteryacademy.com/__launch?to=%2Fcourse%2F258" } });
  });
  await page.route("https://lms.emasteryacademy.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>LMS</title>" }),
  );
  await signInCustomer(context, baseURL!);

  await page.goto("/students/access");
  const card = page.locator("article").filter({ hasText: "أنماط الشخصية MBTI" });
  await expect(card).toBeVisible();
  await expect(card.getByText("من منصة التعلّم")).toBeVisible();
  await expect(card.getByText("وصول مدى الحياة")).toBeVisible();
  await expect(page.getByText("لا يوجد لديك وصول فعّال حالياً.")).toHaveCount(0);

  await card.getByRole("button", { name: /كمّل التعلّم/ }).click();
  await page.waitForURL(/lms\.emasteryacademy\.com\/__launch/);
  expect(sent).toEqual({ lmsCourseId: 258 });
});

test("an LMS course with no purchase continues from the dashboard", async ({ page, context, baseURL }) => {
  await mockLms(page);
  let sent: unknown;
  await page.route("**/api/lms/launch", async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ json: { mode: "cookie", redirectUrl: "https://lms.emasteryacademy.com/__launch?to=%2Fcourse%2F169" } });
  });
  await page.route("https://lms.emasteryacademy.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>LMS</title>" }),
  );
  await skipOnboarding(context, baseURL!);

  await page.goto("/students");
  await page.locator("#resume-learning-title").waitFor();
  await page.getByRole("button", { name: /كمّل التعلّم/ }).first().click();
  await page.waitForURL(/lms\.emasteryacademy\.com\/__launch/);
  expect(sent).toEqual({ lmsCourseId: 169 });
});

const ENDED_COURSES = {
  ...COURSES,
  items: [
    { ...COURSES.items[0], lms_course_id: 47, title: "فكرة مشروعك", progress_percent: 57, status: "expired", is_expired: true, expires_at: "2025-11-28T00:00:00" },
    { ...COURSES.items[0], lms_course_id: 203, title: "التأمين الطبي", progress_percent: 100, status: "expired", is_expired: true, expires_at: "2025-11-18T00:00:00" },
  ],
};
const NO_ACCESS = { items: [], total: 0, limit: 100, offset: 0 };

/** /me/entitlements by `status`; whatever isn't given is empty. */
async function mockAccess(page: Page, byStatus: Record<string, unknown[]>, enrollments: unknown): Promise<void> {
  await page.route("**/api/b2c/me/entitlements**", (route) => {
    const items = byStatus[new URL(route.request().url()).searchParams.get("status") ?? ""] ?? [];
    return route.fulfill({ json: { ...NO_ACCESS, items, total: items.length } });
  });
  await page.route("**/api/b2c/me/lms/enrollments", (route) => route.fulfill({ json: enrollments }));
}

const ENDED_ACCESS = { ...COURSE_ACCESS, status: "expired", starts_at: "2024-11-28T00:00:00", expires_at: "2025-11-28T00:00:00", product_title: "فكرة مشروعك" };
const NO_ENROLLMENTS = { items: [], total: 0, ended_items: [] };

test("ended programs are not shown on the dashboard, only a link to the ended tab", async ({ page, context, baseURL }) => {
  await mockLms(page);
  await page.route("**/api/b2c/me/lms/courses**", (route) => route.fulfill({ json: ENDED_COURSES }));
  await page.route("**/api/b2c/me/products**", (route) => route.fulfill({ json: NO_ACCESS }));
  await mockAccess(page, { expired: [ENDED_ACCESS] }, NO_ENROLLMENTS);
  await skipOnboarding(context, baseURL!);

  await page.goto("/students");
  await expect(page.getByRole("heading", { name: "لا يوجد برنامج فعّال حالياً" })).toBeVisible();
  await expect(page.getByText("التأمين الطبي")).toHaveCount(0);
  await expect(page.getByText("فكرة مشروعك")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /كمّل/ })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("dashboard-ended.png"), fullPage: true });

  await page.getByRole("link", { name: "برامجي المنتهية" }).click();
  await expect(page).toHaveURL(/\/students\/access\?status=expired$/);
  await expect(page.locator("article").filter({ hasText: "فكرة مشروعك" })).toBeVisible();
});

test("an ended program is left out next to one that is open", async ({ page, context, baseURL }) => {
  await mockLms(page);
  await page.route("**/api/b2c/me/lms/courses**", (route) =>
    route.fulfill({ json: { ...COURSES, items: [...COURSES.items, ENDED_COURSES.items[1]] } }),
  );
  await skipOnboarding(context, baseURL!);

  await page.goto("/students");
  await page.locator("#resume-learning-title").waitFor();
  await expect(page.getByRole("button", { name: /كمّل/ }).first()).toBeVisible();
  await expect(page.getByText("التأمين الطبي")).toHaveCount(0);
});

test("courses from the student's company are tagged and listed in «تعلّمي»", async ({ page, context, baseURL }) => {
  await mockLms(page);
  const course = { ...COURSES.items[0], lms_course_id: 180, title: "قوانين القيادة", access_source: "company" };
  await page.route("**/api/b2c/me/lms/courses**", (route) => route.fulfill({ json: { ...COURSES, items: [course] } }));
  await page.route("**/api/b2c/me/products**", (route) => route.fulfill({ json: NO_ACCESS }));
  await mockAccess(page, {}, {
    ...NO_ENROLLMENTS,
    total: 1,
    items: [{ ...LMS_ENROLLMENTS.items[0], lms_course_id: 180, title: "قوانين القيادة", expires_at: null, access_source: "company" }],
  });
  await skipOnboarding(context, baseURL!);

  await page.goto("/students");
  await expect(page.getByRole("heading", { name: "قوانين القيادة" }).first()).toBeVisible();
  await expect(page.getByText(/من شركتك/).first()).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("dashboard-company.png"), fullPage: true });

  await page.goto("/students/access");
  const card = page.locator("article").filter({ hasText: "قوانين القيادة" });
  await expect(card.getByText("من شركتك")).toBeVisible();
  await expect(card.getByText("وصول مدى الحياة")).toHaveCount(0);
});

test("«تعلّمي» opens on the ended tab when nothing is active", async ({ page, context, baseURL }) => {
  await page.route("**/api/b2c/me/lms/courses**", (route) => route.fulfill({ json: ENDED_COURSES }));
  await mockAccess(page, { expired: [ENDED_ACCESS] }, {
    ...NO_ENROLLMENTS,
    ended_items: [
      { ...LMS_ENROLLMENTS.items[0], expires_at: "2025-10-01T00:00:00", product_slug: "course-258" },
      { ...LMS_ENROLLMENTS.items[0], lms_course_id: 259, title: "برنامج قديم", expires_at: "2025-09-01T00:00:00" },
      {
        ...LMS_ENROLLMENTS.items[0],
        lms_course_id: 110,
        title: "تقييم أداء الموظفين",
        is_diploma: true,
        expires_at: "2025-09-22T00:00:00",
        product_slug: "diploma-110",
        extension: { extended_days: 365, amount_minor: 5600, currency_code: "USD" },
      },
    ],
  });
  await signInCustomer(context, baseURL!);

  await page.goto("/students/access");
  await expect(page.getByRole("button", { name: "المنتهي", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("انتهت مدة وصولك إلى برامجك")).toBeVisible();
  await expect(page.locator("article").filter({ hasText: "فكرة مشروعك" })).toBeVisible();
  // On sale and sells an extension: extended here, not bought again.
  const onSale = page.locator("article").filter({ hasText: "تقييم أداء الموظفين" });
  await expect(onSale.getByText("دبلوم", { exact: true })).toBeVisible();
  await expect(onSale.getByRole("button", { name: /^تمديد الوصول:/ })).toBeVisible();
  await expect(onSale.getByRole("link", { name: "جدّد وصولك" })).toHaveCount(0);
  // Enrolled by the LMS with no purchase and no extension: renewed from its product page while on sale, never launched.
  const lmsOnly = page.locator("article").filter({ hasText: "أنماط الشخصية MBTI" });
  await expect(lmsOnly.getByRole("link", { name: "جدّد وصولك" })).toHaveAttribute("href", /258/);
  await expect(lmsOnly.getByRole("button", { name: /كمّل التعلّم/ })).toHaveCount(0);
  await expect(page.locator("article").filter({ hasText: "برنامج قديم" }).getByText("غير متاح للشراء")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("access-ended.png"), fullPage: true });

  // Their own choice wins, and the empty tab says where the programs are.
  await page.getByRole("button", { name: "الفعّال", exact: true }).click();
  await expect(page.getByText("لا يوجد لديك وصول فعّال حالياً.")).toBeVisible();
  await page.getByRole("button", { name: "عرض برامجي المنتهية" }).click();
  await expect(page.locator("article").filter({ hasText: "فكرة مشروعك" })).toBeVisible();
});

test("«تعلّمي» stays on the active tab when something is active", async ({ page, context, baseURL }) => {
  await page.route("**/api/b2c/me/lms/courses**", (route) => route.fulfill({ json: { ...COURSES, items: [] } }));
  // An older backend sends no `ended_items`.
  await mockAccess(page, { active: [], expired: [ENDED_ACCESS] }, LMS_ENROLLMENTS);
  await signInCustomer(context, baseURL!);

  await page.goto("/students/access");
  await expect(page.locator("article").filter({ hasText: "أنماط الشخصية MBTI" })).toBeVisible();
  await expect(page.getByRole("button", { name: "الفعّال", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("article").filter({ hasText: "فكرة مشروعك" })).toHaveCount(0);
});

test("with no bookings, «تصفّح الاستشارات» opens the consultations tab of the search", async ({ page, context, baseURL }) => {
  await page.route("**/api/b2c/**/bookings**", (route) => route.fulfill({ json: [] }));
  await signInCustomer(context, baseURL!);

  await page.goto("/students/consultations");
  await page.getByRole("main").getByRole("link", { name: "تصفّح الاستشارات" }).click();
  await expect(page).toHaveURL(/\/search\?type=consultation$/);
  await expect(page.getByRole("navigation", { name: "تصفية النتائج حسب النوع" }).locator('[aria-current="page"]')).toContainText("استشارات");
  await expect(page.locator('main a[href^="/consultations/"]').first()).toBeVisible();
});
