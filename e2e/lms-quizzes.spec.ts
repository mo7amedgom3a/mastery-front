import { execFileSync } from "node:child_process";

import { expect, test } from "@playwright/test";

import { customerApi, json, localSql, qa, signInCustomer } from "./support";

/*
 * LMS quiz results reach the student dashboard through the learner sync (legacy `MAS_QUI_Attendance`, mirrored
 * locally) and show without an LMS session. The QA customer has no LMS token, so /me/lms/quizzes answers from the
 * stored results. Temporary attempts on two real quizzes cover both ways the LMS stores the pass mark:
 *   quiz 107: minScore 56 of 80 (an absolute mark). Attempt 1 has totalDegree 0 (as 2022–May 2026 rows do) and
 *             answers worth 64; attempt 2 scored 40. Best = 64 / 80 = 80 %, passed, 2 attempts.
 *   quiz 708: minScore 70 of 170 (a percentage). 110 / 170 = 65 %, not passed. An unfinished 170 is ignored.
 *   quiz 76:  totalDegree 0 and no answer rows: the mark is unknown, never shown as a 0 or a fail.
 *   quiz 528: totalDegree 0 and every answer degree 0 (as 2023–May 2026 rows are): the mark is rebuilt from the
 *             chosen options. 5 questions of 10; four answered right, the fifth with a right and a wrong option
 *             (earns nothing): 40 / 50 = 80 %, passed.
 * Local stack only.
 */

const IDS = { from: 990_000_201, to: 990_000_299 };
const QUIZZES = [107, 708, 76, 528];

function runLearnerSync(customerId: string): void {
  const code = `
import asyncio, os, uuid
from app.core.config import get_settings
from app.modules.temporal.infrastructure.client import connect_temporal_client
async def main():
    settings = get_settings()
    client = await connect_temporal_client(settings)
    await client.execute_workflow("LegacyLearnerSyncWorkflow", args=["${customerId}"], id="e2e-" + uuid.uuid4().hex,
                                  task_queue=settings.temporal_legacy_sync_task_queue)
asyncio.run(main())
os._exit(0)
`;
  const worker = process.env.E2E_WORKER_CONTAINER ?? "unified_worker";
  execFileSync("docker", ["exec", worker, "python", "-c", code], { encoding: "utf-8", stdio: "pipe" });
}

type QuizList = {
  source: string;
  lms_error: string | null;
  items: { quiz_title: string | null; score: number | null; max_score: number | null; score_percent: number | null;
           passed: boolean | null; attempts: number | null; product_slug: string | null }[];
};

let customerId = "";
let lmsUser = "";

function cleanup(): void {
  localSql(`
    DELETE FROM legacy.MAS_QUE_ATT_Given_Answers WHERE Id BETWEEN ${IDS.from} AND ${IDS.to};
    DELETE FROM legacy.MAS_QUI_ATT_Details WHERE Id BETWEEN ${IDS.from} AND ${IDS.to};
    DELETE FROM legacy.MAS_QUI_Attendance WHERE Id BETWEEN ${IDS.from} AND ${IDS.to};
    ${customerId ? `DELETE FROM b2c.learner_quiz_results WHERE customer_id = '${customerId}' AND lms_quiz_id IN (${QUIZZES.join(",")});` : ""}`);
}

test.beforeAll(() => {
  const row = localSql(`SELECT CAST(customer_id AS NVARCHAR(36)) + '|' + CAST(lms_numeric_user_id AS NVARCHAR(20))
                        FROM b2c.customers WHERE email = N'${qa().customer}'`);
  [customerId, lmsUser] = row.split("|");
  if (!/^\d+$/.test(lmsUser ?? "")) throw new Error(`QA customer ${qa().customer} has no LMS user id`);
  const quizzes = localSql(`SELECT COUNT(*) FROM legacy.MAS_COU_Quizz WHERE Id IN (${QUIZZES.join(",")})`);
  if (quizzes !== String(QUIZZES.length)) throw new Error(`Quizzes ${QUIZZES.join("/")} are not all in the local LMS mirror`);
  cleanup();
  localSql(`
    INSERT INTO legacy.MAS_QUI_Attendance (Id, userId, attendedAt, finished, totalDegree, quizzId) VALUES
      (${IDS.from}, ${lmsUser}, '2024-03-10', 1, 0, 107),
      (${IDS.from + 1}, ${lmsUser}, '2024-03-12', 1, 40, 107),
      (${IDS.from + 2}, ${lmsUser}, '2025-01-05', 1, 110, 708),
      (${IDS.from + 3}, ${lmsUser}, '2025-01-06', 0, 170, 708),
      (${IDS.from + 4}, ${lmsUser}, '2023-06-01', 1, 0, 76);
    INSERT INTO legacy.MAS_QUI_ATT_Details (Id, attendanceId, degree) VALUES
      (${IDS.from}, ${IDS.from}, 30), (${IDS.from + 1}, ${IDS.from}, 34);
    INSERT INTO legacy.MAS_QUI_Attendance (Id, userId, attendedAt, finished, totalDegree, quizzId) VALUES
      (${IDS.from + 5}, ${lmsUser}, '2025-04-02', 1, 0, 528);
    WITH q AS (SELECT Id, ROW_NUMBER() OVER (ORDER BY Id) AS n FROM legacy.MAS_QUI_Questions WHERE quizzId = 528)
    INSERT INTO legacy.MAS_QUI_ATT_Details (Id, attendanceId, degree)
    SELECT ${IDS.from + 10} + n, ${IDS.from + 5}, 0 FROM q;
    WITH q AS (SELECT Id, ROW_NUMBER() OVER (ORDER BY Id) AS n FROM legacy.MAS_QUI_Questions WHERE quizzId = 528),
    picked AS (
      SELECT q.n, q.Id AS questionId, (SELECT MIN(o.Id) FROM legacy.MAS_QUI_QUE_Answers o
                                       WHERE o.questionId = q.Id AND o.isCorrectAnswer = 1) AS answerId FROM q
      UNION ALL
      SELECT q.n, q.Id, (SELECT MIN(o.Id) FROM legacy.MAS_QUI_QUE_Answers o
                         WHERE o.questionId = q.Id AND ISNULL(o.isCorrectAnswer, 0) = 0) FROM q WHERE q.n = 5)
    INSERT INTO legacy.MAS_QUE_ATT_Given_Answers (Id, attendId, questionId, answerId)
    SELECT ${IDS.from + 20} + ROW_NUMBER() OVER (ORDER BY n, answerId), ${IDS.from + 10} + n, questionId, answerId
    FROM picked;`);
  runLearnerSync(customerId);
});

test.afterAll(() => cleanup());

test("stored LMS quiz results show without an LMS session", async ({ page, context, baseURL }) => {
  const api = await customerApi();
  const list = await json<QuizList>(await api.get("/api/v1/me/lms/quizzes"));
  await api.dispose();
  expect(list.source).toBe("stored");
  expect(list.lms_error).toBe("lms_reauth_required");

  const quiz107 = list.items.find((q) => q.score === 64);
  expect(quiz107).toMatchObject({ max_score: 80, score_percent: 80, passed: true, attempts: 2 });
  const quiz708 = list.items.find((q) => q.max_score === 170);
  expect(quiz708).toMatchObject({ score: 110, score_percent: 65, passed: false, attempts: 1 });
  const rebuilt = list.items.find((q) => q.max_score === 50 && q.score === 40);
  expect(rebuilt).toMatchObject({ score_percent: 80, passed: true, attempts: 1 });
  const unknown = list.items.find((q) => q.score === null);
  expect(unknown).toMatchObject({ score_percent: null, passed: null, attempts: 1 });

  await signInCustomer(context, baseURL!);
  await page.goto("/students/exams");
  await expect(page.getByRole("note")).toContainText("آخر نتائجك المحفوظة من منصة التعلّم");
  const cards = page.getByRole("article");
  const passedCard = cards.filter({ hasText: quiz107!.quiz_title! }).filter({ hasText: "64 من 80" });
  await expect(passedCard).toContainText("ناجح");
  await expect(passedCard).toContainText("64 من 80");
  await expect(passedCard).toContainText("2 محاولات");
  const failedCard = cards.filter({ hasText: quiz708!.quiz_title! });
  await expect(failedCard).toContainText("لم ينجح");
  await expect(failedCard).toContainText("65%");
  await expect(cards.filter({ hasText: unknown!.quiz_title! })).toContainText("النتيجة غير متاحة");
  await expect(cards.filter({ hasText: rebuilt!.quiz_title! }).filter({ hasText: "40 من 50" })).toContainText("ناجح");

  await page.getByRole("button", { name: "ناجح", exact: true }).click();
  await expect(cards.filter({ hasText: quiz708!.quiz_title! })).toHaveCount(0);
  await expect(passedCard).toBeVisible();
});

test("a second sync changes nothing", () => {
  const before = localSql(`SELECT CONVERT(NVARCHAR(30), MAX(synced_at), 126) FROM b2c.learner_quiz_results
                           WHERE customer_id = '${customerId}' AND lms_quiz_id IN (${QUIZZES.join(",")})`);
  runLearnerSync(customerId);
  const after = localSql(`SELECT CONVERT(NVARCHAR(30), MAX(synced_at), 126) + '|' + CAST(COUNT(*) AS NVARCHAR(5))
                          FROM b2c.learner_quiz_results
                          WHERE customer_id = '${customerId}' AND lms_quiz_id IN (${QUIZZES.join(",")})`);
  expect(after).toBe(`${before}|4`);
});
