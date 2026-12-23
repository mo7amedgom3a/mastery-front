"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, LoaderCircle, MessageSquareText, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Button, ButtonLink, buttonClass } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { ApiError } from "@/lib/api/client";
import { learningPathKeys, type LearningPath } from "@/lib/api/learning-paths";
import { cn } from "@/lib/cn";
import { formatCount, formatNumber } from "@/lib/format";

import { HOUR_FORMS } from "../../model/labels";
import { streamPlannerTurn, type PlannerEvent } from "../../model/stream";
import { PathCard, toCardData } from "../hub/path-card";
import { PlannerCost, PlannerPointsUsedUp, plannerErrorText, usePlannerPoints } from "../planner-points";

const GOALS = ["أريد أن أصبح مدير مبيعات", "أبدأ من الصفر في التسويق الرقمي", "أطوّر مهاراتي في القيادة", "أحصل على شهادة مهنية في الموارد البشرية"];
const HOURS = [2, 3, 5, 8, 12];
const BUDGETS = [0, 50, 100, 250, 500];
const STEPS = ["هدفك", "وقتك وميزانيتك", "المراجعة", "اختر مسارك"] as const;

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

type Build = { running: boolean; progress: string[]; question: { text: string; options: string[] } | null; error: string | null };

/**
 * A new path in four short steps, one question each: the goal, the weekly time and budget, a review,
 * then the planner builds it (and, on request, an alternative) and the student picks.
 */
export function WizardPage() {
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState("");
  const [hours, setHours] = useState(3);
  const [budget, setBudget] = useState<number | null>(100);
  const [sessionId] = useState(newId);
  const [paths, setPaths] = useState<LearningPath[]>([]);
  const [answer, setAnswer] = useState("");
  const [build, setBuild] = useState<Build>({ running: false, progress: [], question: null, error: null });
  const abort = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const plannerPoints = usePlannerPoints();

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => heading.current?.focus(), [step]);

  const brief = () =>
    [
      `هدفي: ${goal.trim()}.`,
      `وقتي للتعلّم: ${formatCount(hours, HOUR_FORMS)} أسبوعيًا.`,
      budget === null ? "لا أحدّد ميزانية." : budget === 0 ? "أريد مسارًا بلا تكلفة إضافية قدر الإمكان." : `ميزانيتي الشهرية: ${formatNumber(budget)} دولار.`,
    ].join(" ");

  const onEvent = (event: PlannerEvent) => {
    if (event.type === "tool_call") setBuild((b) => (b.progress.includes(event.label) ? b : { ...b, progress: [...b.progress, event.label] }));
    else if (event.type === "final") {
      const { reply, path } = event;
      if (path) {
        setPaths((items) => [...items.filter((item) => item.path_id !== path.path_id), path]);
        setStep(3);
      } else if (reply.kind === "ask") {
        setBuild((b) => ({ ...b, question: { text: reply.question, options: reply.options } }));
      } else if (reply.kind === "message" || reply.kind === "unavailable") {
        setBuild((b) => ({ ...b, error: reply.text }));
      }
    } else if (event.type === "error") {
      setBuild((b) => ({ ...b, error: plannerErrorText(event, "تعذّر بناء المسار الآن. حاول مجددًا بعد قليل.") }));
    }
  };

  const send = async (message: string) => {
    if (plannerPoints.blocked) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setBuild({ running: true, progress: [], question: null, error: null });
    try {
      await streamPlannerTurn({ message, sessionId, mode: "build", locale: "ar", action: "build_now" }, onEvent, controller.signal);
      void queryClient.invalidateQueries({ queryKey: learningPathKeys.all });
    } catch (error) {
      if (controller.signal.aborted) return;
      const limited = error instanceof ApiError && error.status === 429;
      setBuild((b) => ({ ...b, error: limited ? "طلبات كثيرة في وقت قصير. انتظر قليلًا ثم حاول." : "تعذّر الاتصال بالمخطِّط. حاول مجددًا." }));
    } finally {
      if (!controller.signal.aborted) {
        setBuild((b) => ({ ...b, running: false }));
        plannerPoints.refresh();
      }
    }
  };

  const alternative = () => void send(`${brief()} اقترح مسارًا بديلًا مختلفًا عن «${paths[0]?.title ?? ""}»: ترتيب أو محتوى آخر يحقق الهدف نفسه.`);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Link href={routes.studentLearningPath()} className="inline-flex items-center gap-1.5 self-start text-sm text-fg-muted no-underline hover:text-fg">
        <ArrowRight aria-hidden="true" className="size-4" />
        كل مساراتي
      </Link>

      <ol aria-label="خطوات بناء المسار" className="m-0 flex list-none gap-2 p-0">
        {STEPS.map((label, index) => (
          <li key={label} aria-current={index === step ? "step" : undefined} className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className={cn("h-1 rounded-full", index <= step ? "bg-accent" : "bg-line")} />
            <span className={cn("truncate text-xs", index === step ? "font-bold" : "text-fg-muted")}>
              {formatNumber(index + 1)}. {label}
            </span>
          </li>
        ))}
      </ol>

      <section className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-5 md:p-7">
        {step === 0 ? (
          <>
            <h2 ref={heading} tabIndex={-1} className="m-0 text-xl font-bold outline-none">
              ما الهدف الذي تريد الوصول إليه؟
            </h2>
            <label htmlFor="lp-goal" className="sr-only">
              هدفك
            </label>
            <textarea
              id="lp-goal"
              rows={3}
              maxLength={400}
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              placeholder="مثال: أريد أن أنتقل إلى إدارة المبيعات خلال سنة"
              className="w-full resize-y rounded-ctl border border-line bg-surface p-3 leading-7 outline-none focus:border-accent"
            />
            <div className="flex flex-wrap gap-2">
              {GOALS.map((item) => (
                <button key={item} type="button" onClick={() => setGoal(item)} className="cursor-pointer rounded-full border border-line px-3 py-1 text-sm text-fg-muted hover:border-accent hover:text-fg">
                  {item}
                </button>
              ))}
            </div>
            <div className="flex justify-end">
              <Button disabled={goal.trim().length < 4} onClick={() => setStep(1)}>
                التالي
                <ArrowLeft aria-hidden="true" className="size-4" />
              </Button>
            </div>
          </>
        ) : null}

        {step === 1 ? (
          <>
            <h2 ref={heading} tabIndex={-1} className="m-0 text-xl font-bold outline-none">
              كم وقتًا وميزانية تخصّص للتعلّم؟
            </h2>
            <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className="mb-2 text-sm text-fg-muted">ساعات أسبوعيًا</legend>
              <div className="flex flex-wrap gap-2">
                {HOURS.map((value) => (
                  <button key={value} type="button" aria-pressed={hours === value} onClick={() => setHours(value)} className={buttonClass({ variant: hours === value ? "secondary" : "soft", size: "sm" })}>
                    {formatCount(value, HOUR_FORMS)}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className="mb-2 text-sm text-fg-muted">ميزانية شهرية</legend>
              <div className="flex flex-wrap gap-2">
                {BUDGETS.map((value) => (
                  <button key={value} type="button" aria-pressed={budget === value} onClick={() => setBudget(value)} className={buttonClass({ variant: budget === value ? "secondary" : "soft", size: "sm" })}>
                    {value === 0 ? "بلا تكلفة" : <bdi dir="ltr">${formatNumber(value)}</bdi>}
                  </button>
                ))}
                <button type="button" aria-pressed={budget === null} onClick={() => setBudget(null)} className={buttonClass({ variant: budget === null ? "secondary" : "soft", size: "sm" })}>
                  لا أحدّد
                </button>
              </div>
            </fieldset>
            <p className="m-0 text-xs text-fg-muted">بدء المسار مجاني دائمًا؛ الميزانية تساعدنا على توزيع ما تشتريه على الأشهر.</p>
            <div className="flex justify-between">
              <Button variant="ghost" onClick={() => setStep(0)}>
                <ArrowRight aria-hidden="true" className="size-4" />
                السابق
              </Button>
              <Button onClick={() => setStep(2)}>
                التالي
                <ArrowLeft aria-hidden="true" className="size-4" />
              </Button>
            </div>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <h2 ref={heading} tabIndex={-1} className="m-0 text-xl font-bold outline-none">
              راجع ثم ابنِ مسارك
            </h2>
            <dl className="m-0 flex flex-col gap-2 text-sm">
              <div className="flex gap-3">
                <dt className="w-28 shrink-0 text-fg-muted">الهدف</dt>
                <dd className="m-0">{goal}</dd>
              </div>
              <div className="flex gap-3">
                <dt className="w-28 shrink-0 text-fg-muted">الوقت</dt>
                <dd className="m-0">{formatCount(hours, HOUR_FORMS)} أسبوعيًا</dd>
              </div>
              <div className="flex gap-3">
                <dt className="w-28 shrink-0 text-fg-muted">الميزانية</dt>
                <dd className="m-0">{budget === null ? "غير محددة" : budget === 0 ? "بلا تكلفة" : <bdi dir="ltr">${formatNumber(budget)}</bdi>}</dd>
              </div>
            </dl>
            {build.running ? (
              <ul aria-live="polite" className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm text-fg-muted">
                {(build.progress.length > 0 ? build.progress : ["نقرأ ملفك وتقدّمك…"]).map((label) => (
                  <li key={label} className="flex items-center gap-2">
                    <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
                    {label}
                  </li>
                ))}
              </ul>
            ) : null}
            {build.question ? (
              <form
                className="flex flex-col gap-2 rounded-panel bg-(--fill-soft) p-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (answer.trim()) void send(answer.trim());
                  setAnswer("");
                }}
              >
                <label htmlFor="lp-wizard-answer" className="text-sm leading-6">
                  {build.question.text}
                </label>
                {build.question.options.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {build.question.options.map((option) => (
                      <button key={option} type="button" onClick={() => void send(option)} className="cursor-pointer rounded-full border border-line bg-surface px-3 py-1 text-sm hover:border-accent">
                        {option}
                      </button>
                    ))}
                  </div>
                ) : null}
                <div className="flex gap-2">
                  <input id="lp-wizard-answer" value={answer} onChange={(event) => setAnswer(event.target.value)} className="min-w-0 flex-1 rounded-ctl border border-line bg-surface px-3 py-2 outline-none focus:border-accent" />
                  <Button type="submit" size="sm" disabled={!answer.trim()}>
                    أرسل
                  </Button>
                </div>
              </form>
            ) : null}
            {build.error && !plannerPoints.blocked ? (
              <p role="alert" className="m-0 text-sm text-coral">
                {build.error}
              </p>
            ) : null}
            {plannerPoints.points ? (
              plannerPoints.blocked ? <PlannerPointsUsedUp points={plannerPoints.points} /> : <PlannerCost points={plannerPoints.points} />
            ) : null}
            <div className="flex justify-between">
              <Button variant="ghost" disabled={build.running} onClick={() => setStep(1)}>
                <ArrowRight aria-hidden="true" className="size-4" />
                السابق
              </Button>
              <Button disabled={build.running || plannerPoints.blocked} onClick={() => void send(brief())}>
                {build.running ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Sparkles aria-hidden="true" className="size-4 fill-none" />}
                ابنِ مساري
              </Button>
            </div>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <h2 ref={heading} tabIndex={-1} className="m-0 text-xl font-bold outline-none">
              {paths.length > 1 ? "قارن واختر مسارك" : "مسارك جاهز"}
            </h2>
            <p className="m-0 text-sm text-fg-muted">افتح المسار لتراجعه وتخصّصه، ثم ابدأه مجانًا. حفظناه ضمن مقترحاتك.</p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {paths.map((path, index) => (
                <PathCard key={path.path_id} path={toCardData(path)} highlight={index === 0} />
              ))}
            </div>
            {build.running ? (
              <p aria-live="polite" className="m-0 flex items-center gap-2 text-sm text-fg-muted">
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                {build.progress.at(-1) ?? "نجهّز بديلًا…"}
              </p>
            ) : null}
            {build.error ? (
              <p role="alert" className="m-0 text-sm text-coral">
                {build.error}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {paths.length === 1 ? (
                <Button variant="soft" disabled={build.running || plannerPoints.blocked} onClick={alternative}>
                  <Sparkles aria-hidden="true" className="size-4 fill-none" />
                  اقترح بديلًا
                </Button>
              ) : (
                <ButtonLink variant="soft" href={routes.studentLearningPathCompare(paths.map((path) => path.path_id))}>
                  قارن جنبًا إلى جنب
                </ButtonLink>
              )}
            </div>
          </>
        ) : null}
      </section>

      <Link href={routes.studentLearningPath(true)} className="inline-flex items-center gap-2 self-start text-sm text-fg-muted no-underline hover:text-fg">
        <MessageSquareText aria-hidden="true" className="size-4 fill-none" />
        تفضّل المحادثة؟ تحدّث مع المخطِّط
      </Link>
    </div>
  );
}
