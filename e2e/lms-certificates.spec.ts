import { expect, test } from "@playwright/test";

import { customerApi, json, localSql, qa, signInCustomer } from "./support";

/*
 * Certificates the LMS issued (legacy `MAS_CER_Assigned`, mirrored locally) show on /students/certificates next
 * to B2C ones, open their public verification page, and count in the dashboard and insights totals. The test adds
 * two temporary LMS certificate rows for the QA customer's LMS user, a course one and a SCORM one, and removes them
 * afterwards. Local stack only (localSql).
 */

const IDS = [990_000_101, 990_000_102];
const COURSE_CODE = "E2ELMSC101";
const SCORM_CODE = "SCORM-29-E2E";

type Certificates = {
  items: { certificate_id: string; status: string }[];
  lms_items: { public_code: string; title: string | null; product_type: string; product_slug: string | null; source: string }[];
};

let course: { lmsId: string; slug: string } | null = null;

test.beforeAll(() => {
  localSql(`DELETE FROM legacy.MAS_CER_Assigned WHERE Id IN (${IDS.join(",")})`);
  const lmsUser = localSql(`SELECT lms_numeric_user_id FROM b2c.customers WHERE email = N'${qa().customer}'`);
  if (!/^\d+$/.test(lmsUser)) throw new Error(`QA customer ${qa().customer} has no LMS user id`);
  // A published B2C course the LMS knows, with no B2C certificate of the QA customer yet (else the LMS copy is hidden).
  const row = localSql(`
    SELECT TOP 1 r.lms_reference_id + '|' + p.slug FROM b2c.products p
    JOIN b2c.product_resources pr ON pr.product_id = p.product_id
    JOIN b2c.resources r ON r.resource_id = pr.resource_id AND r.resource_type = N'course'
    JOIN legacy.MAS_DEF_Course lc ON CAST(lc.Id AS NVARCHAR(40)) = r.lms_reference_id
    WHERE p.product_type = N'course' AND p.status = N'published' AND p.deleted_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM b2c.certificates c JOIN b2c.customers cu ON cu.customer_id = c.customer_id
                      WHERE cu.email = N'${qa().customer}' AND c.product_id = p.product_id)
    ORDER BY p.slug`);
  const [lmsId, slug] = row.split("|");
  if (!lmsId || !slug) throw new Error("No published course mapped to an LMS course");
  course = { lmsId, slug };
  localSql(`
    INSERT INTO legacy.MAS_CER_Assigned (Id, userId, certificateId, addedBy, addedDate, certificateCode, courseId)
    VALUES (${IDS[0]}, ${lmsUser}, 1, 1, '2025-07-20', N'${COURSE_CODE}', ${lmsId});
    INSERT INTO legacy.MAS_CER_Assigned (Id, userId, certificateId, addedBy, addedDate, certificateCode, packageId)
    VALUES (${IDS[1]}, ${lmsUser}, 1, 1, '2025-08-01', N'${SCORM_CODE}', 52);`);
});

test.afterAll(() => {
  localSql(`DELETE FROM legacy.MAS_CER_Assigned WHERE Id IN (${IDS.join(",")})`);
});

test("LMS certificates are listed, verifiable and counted", async ({ page, context, baseURL }) => {
  const api = await customerApi();
  const before = await json<Certificates>(await api.get("/api/v1/me/certificates"));
  const lms = before.lms_items.filter((c) => [COURSE_CODE, SCORM_CODE].includes(c.public_code));
  expect(lms).toHaveLength(2);
  const courseCert = lms.find((c) => c.public_code === COURSE_CODE)!;
  expect(courseCert).toMatchObject({ source: "lms", product_type: "course", product_slug: course!.slug });
  expect(courseCert.title).toBeTruthy();
  expect(lms.find((c) => c.public_code === SCORM_CODE)).toMatchObject({ product_type: "scorm", title: null });

  const b2c = before.items.filter((c) => c.status !== "revoked").length;
  const insights = await json<{ learning: { certificates: number } }>(await api.get("/api/v1/me/insights"));
  expect(insights.learning.certificates).toBe(b2c + before.lms_items.length);
  await api.dispose();

  await signInCustomer(context, baseURL!);
  await page.goto("/students/certificates");
  const list = page.getByRole("list", { name: "شهاداتي" });
  const courseCard = list.getByRole("link").filter({ hasText: COURSE_CODE });
  await expect(courseCard).toContainText(courseCert.title!);
  await expect(courseCard).toContainText("من منصة التعلّم");
  await expect(list.getByRole("link").filter({ hasText: SCORM_CODE })).toContainText("شهادة إتمام برنامج تدريبي");

  await courseCard.click();
  await expect(page).toHaveURL(new RegExp(`/verify/${COURSE_CODE}$`));
  await expect(page.getByRole("heading", { name: "شهادة صحيحة وسارية" })).toBeVisible();
  await expect(page.getByText("شهادة صادرة من منصة ماستري السابقة.")).toBeVisible();
  await expect(page.getByText(courseCert.title!.trim()).first()).toBeVisible();
});
