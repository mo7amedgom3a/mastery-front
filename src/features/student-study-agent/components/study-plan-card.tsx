"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, CalendarRange, ChevronDown, LoaderCircle, TriangleAlert } from "lucide-react";
import { useId, useState } from "react";

import { BidiText } from "@/components/content/bidi";
import { Button, ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { dateFromKey, dayKey } from "@/features/student-planner/model/calendar";
import { studyQueries, type StudyPlan, type StudyPlanChoices, type StudyPlanSession } from "@/lib/api/study";
import { cn } from "@/lib/cn";
import { formatCalendarDate, formatCount, formatLongDate, formatNumber } from "@/lib/format";

import { LESSON_FORMS, MINUTE_FORMS, SESSION_FORMS, SESSION_LABEL, WEEKDAYS } from "../model/copy";
import { useStudyPlan } from "../model/use-study-plan";
import { Switch } from "./switch";

/** Sessions shown before the student asks for all of them. */
const FIRST_SESSIONS = 3;
const PACES = [15, 20, 30, 45, 60, 90, 120, 180, 240];

type Draft = ReturnType<typeof useStudyPlan>;

/** A schedule to agree on: look at it, change it, then put it in the planner. Nothing is saved before that. */
export function StudyPlanCard({ draft, draftId }: { draft: StudyPlan; draftId: string }) {
  const state = useStudyPlan(draft, draftId);
  const [editing, setEditing] = useState(false);
  const [replace, setReplace] = useState(true);
  const id = useId();
  const { plan, working, problem, saving, saveError } = state;
  const old = plan.starts_on < dayKey(new Date());

  if (state.saved) return <SavedPlan plan={plan} showDate={state.savedNow} />;

  return (
    <section aria-labelledby={`${id}-title`} className="flex max-w-xl flex-col gap-4 rounded-panel border border-line p-4">
      <header className="flex items-start gap-3">
        <CalendarRange aria-hidden="true" className="mt-1 size-5 shrink-0 text-fg-muted" />
        <div className="min-w-0 flex-1">
          <h3 id={`${id}-title`} className="m-0 text-base leading-7 font-bold">
            خطة «<BidiText text={plan.course.title} />»
          </h3>
          <p className="m-0 text-[13px] leading-5 text-fg-muted">مسودة. لا يُحفظ شيء حتى تؤكد.</p>
        </div>
        {working ? <LoaderCircle aria-hidden="true" className="mt-1 size-4 shrink-0 animate-spin text-fg-muted" /> : null}
      </header>

      <div aria-busy={working} className={cn("flex flex-col gap-4 transition-opacity", (working || problem) && "opacity-50")}>
        <Summary plan={plan} />
        {plan.late ? <Late plan={plan} disabled={working} onPace={(minutes) => state.change({ minutes })} /> : null}
        <Sessions plan={plan} />
      </div>

      {problem ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm leading-6 text-danger">
          <p className="m-0">{problem.text}</p>
          {problem.neededMinutes ? (
            <Button variant="soft" size="sm" onClick={() => state.change({ minutes: problem.neededMinutes })}>
              اجعل الجلسة {formatCount(problem.neededMinutes, MINUTE_FORMS)}
            </Button>
          ) : (
            <Button variant="soft" size="sm" onClick={state.retry}>
              حاول مرة أخرى
            </Button>
          )}
        </div>
      ) : null}

      <div className="border-t border-line pt-1">
        <button
          type="button"
          aria-expanded={editing}
          aria-controls={`${id}-edit`}
          onClick={() => setEditing((value) => !value)}
          className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 border-0 bg-transparent p-0 text-start font-[inherit] text-sm font-semibold text-fg"
        >
          عدّل الخطة
          <ChevronDown aria-hidden="true" className={cn("size-4 text-fg-muted transition-transform motion-reduce:transition-none", editing && "rotate-180")} />
        </button>
        <div id={`${id}-edit`} hidden={!editing}>
          {editing ? <Edit state={state} /> : null}
        </div>
      </div>

      {plan.current_plan ? (
        <Switch
          label="استبدل خطتك الحالية لهذه الدورة"
          hint={replace ? "تنتقل الخطة الحالية إلى الخطط السابقة، وتُحذف جلساتها القادمة التي لم تنجزها." : "تبقى الخطتان معًا في مخططك."}
          checked={replace}
          onChange={setReplace}
        />
      ) : null}

      {saveError ? (
        <p role="alert" className="m-0 text-sm leading-6 text-danger">
          {saveError}
        </p>
      ) : null}
      {old ? (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm leading-6">
          <p className="m-0 text-fg-muted">مرّ موعد بداية هذه المسودة.</p>
          <Button onClick={state.retry} disabled={working}>
            حدّث المواعيد
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button onClick={() => state.save(replace)} disabled={working || saving || problem !== null} className="gap-2">
            {saving ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
            {saving ? "نحفظها…" : "احفظ في مخططي"}
          </Button>
          {/* What a change did, beside the button: the summary may be out of sight above. */}
          <p aria-live="polite" className="m-0 text-[13px] leading-5 text-fg-muted tabular-nums">
            {working ? "نحسب الخطة…" : problem ? null : `${formatCount(plan.sessions.length, SESSION_FORMS)}، تنتهي ${formatCalendarDate(plan.ends_on)}`}
          </p>
        </div>
      )}
    </section>
  );
}

function SavedPlan({ plan, showDate }: { plan: StudyPlan; showDate: boolean }) {
  return (
    <section role="status" className="flex max-w-xl flex-wrap items-center gap-3 rounded-panel border border-line p-4">
      <CalendarCheck aria-hidden="true" className="size-5 shrink-0 text-fg-muted" />
      <div className="min-w-0 flex-1 basis-48">
        <p className="m-0 text-sm leading-6 font-bold">
          خطة «<BidiText text={plan.course.title} />» في مخططك
        </p>
        {/* What was saved may differ from the draft in the message, so its dates show only right after saving. */}
        {showDate ? <p className="m-0 text-[13px] leading-5 text-fg-muted">أول جلسة {formatLongDate(dateFromKey(plan.starts_on))}.</p> : null}
      </div>
      <ButtonLink href={routes.studentPlanner(showDate ? plan.starts_on : undefined)} variant="soft" size="sm">
        افتح المخطط
      </ButtonLink>
    </section>
  );
}

function Summary({ plan }: { plan: StudyPlan }) {
  const days = WEEKDAYS.filter((day) => plan.choices.days.includes(day.value));
  const facts = [
    { name: "تنتهي", value: formatCalendarDate(plan.ends_on) },
    { name: "مدة الجلسة", value: `نحو ${formatCount(plan.minutes, MINUTE_FORMS)}` },
    { name: "الجلسات", value: formatCount(plan.sessions.length, SESSION_FORMS) },
    { name: "الدروس", value: formatCount(plan.lessons, LESSON_FORMS) },
  ];
  const notes = [
    days.length === 7 ? "كل أيام الأسبوع." : `أيام المذاكرة: ${days.map((day) => day.label).join("، ")}.`,
    plan.finished_lessons > 0 ? `خارج الخطة: ${formatCount(plan.finished_lessons, LESSON_FORMS)} قبل نقطة البداية أو أنهيتها.` : null,
    plan.estimated ? "بعض الدروس بلا مدة مسجّلة، فقدّرنا مدتها." : null,
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-2">
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        {facts.map((fact) => (
          <div key={fact.name} className="min-w-0">
            <dt className="text-[13px] leading-5 text-fg-muted">{fact.name}</dt>
            <dd className="m-0 text-sm leading-6 font-semibold tabular-nums">{fact.value}</dd>
          </div>
        ))}
      </dl>
      <p className="m-0 text-[13px] leading-6 text-fg-muted">{notes.join(" ")}</p>
    </div>
  );
}

function Late({ plan, disabled, onPace }: { plan: StudyPlan; disabled: boolean; onPace: (minutes: number) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-ctl bg-(--fill-soft) p-3 text-sm leading-6">
      <p className="m-0 flex-1 basis-56">
        {plan.choices.end_on ? `لا تكتمل الدروس قبل ${formatCalendarDate(plan.choices.end_on)}.` : null}
        {plan.needed_minutes ? null : " أضف أيامًا أو أخّر تاريخ الانتهاء."}
      </p>
      {plan.needed_minutes ? (
        <Button variant="soft" size="sm" disabled={disabled} onClick={() => onPace(plan.needed_minutes ?? plan.minutes)}>
          اجعل الجلسة {formatCount(plan.needed_minutes, MINUTE_FORMS)}
        </Button>
      ) : null}
    </div>
  );
}

function Sessions({ plan }: { plan: StudyPlan }) {
  const [all, setAll] = useState(false);
  const shown = all ? plan.sessions : plan.sessions.slice(0, FIRST_SESSIONS);
  const clashes = plan.sessions.filter((session) => session.clash).length;
  return (
    <div className="flex flex-col gap-2">
      <ol aria-label="جلسات الخطة" tabIndex={all ? 0 : undefined} className={cn("m-0 flex list-none flex-col p-0", all && "max-h-96 overflow-y-auto overscroll-contain")}>
        {shown.map((session, index) => (
          <SessionRow key={`${session.date}-${index}`} session={session} full={all} />
        ))}
      </ol>
      {plan.sessions.length > FIRST_SESSIONS ? (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll((value) => !value)}
          className="min-h-9 w-fit cursor-pointer border-0 bg-transparent p-0 font-[inherit] text-sm font-semibold text-fg underline underline-offset-4"
        >
          {all ? "اعرض أول الجلسات فقط" : `اعرض كل الجلسات (${formatNumber(plan.sessions.length)})`}
        </button>
      ) : null}
      {clashes > 0 && !all ? (
        <p className="m-0 text-[13px] leading-5 text-fg-muted">{`تتعارض ${formatCount(clashes, SESSION_FORMS)} مع مواعيد أخرى في مخططك.`}</p>
      ) : null}
    </div>
  );
}

const partOf = (lesson: StudyPlanSession["lessons"][number]) => (lesson.parts > 1 ? ` (الجزء ${formatNumber(lesson.part)} من ${formatNumber(lesson.parts)})` : "");

/** `full`: one lesson a line; otherwise two lines at most, so the card fits beside the chat. */
function SessionRow({ session, full }: { session: StudyPlanSession; full: boolean }) {
  return (
    <li className="flex flex-col gap-1 border-t border-line py-2.5 text-sm leading-6 first:border-t-0 first:pt-0">
      <p className="m-0 flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-semibold">{formatLongDate(dateFromKey(session.date))}</span>
        <span className="text-[13px] text-fg-muted tabular-nums">
          {SESSION_LABEL[session.kind]} · {formatCount(session.minutes, MINUTE_FORMS)}
        </span>
      </p>
      {session.kind === "study" && !full ? (
        <p className="m-0 line-clamp-2 text-[13px] leading-6 text-fg-muted">{session.lessons.map((lesson) => lesson.name.trim() + partOf(lesson)).join("، ")}</p>
      ) : session.kind === "study" ? (
        <ul className="m-0 flex list-none flex-col p-0 text-[13px] leading-6 text-fg-muted">
          {session.lessons.map((lesson) => (
            <li key={`${lesson.lesson_id}-${lesson.part}`}>
              <BidiText text={lesson.name} />
              {partOf(lesson)}
            </li>
          ))}
        </ul>
      ) : null}
      {session.clash ? (
        <p className="m-0 flex items-start gap-1.5 text-[13px] leading-6">
          <TriangleAlert aria-hidden="true" className="mt-1 size-4 shrink-0" />
          <span>
            في الوقت نفسه: <BidiText text={session.clash} />
          </span>
        </p>
      ) : null}
    </li>
  );
}

/** A date being typed is complete only at its last digit, so it is sent when it makes sense. */
function DateField({ label, value, min, optional = false, onCommit }: { label: string; value: string; min: string; optional?: boolean; onCommit: (value: string | null) => void }) {
  const id = useId();
  const [typed, setTyped] = useState(value);
  return (
    <div className="ma-field min-w-0">
      <label htmlFor={id} className="ma-label">
        {label}
      </label>
      <input
        id={id}
        type="date"
        min={min}
        value={typed}
        onChange={(event) => {
          const next = event.target.value;
          setTyped(next);
          if (next >= min && next !== value) onCommit(next);
        }}
        onBlur={() => {
          if (typed === value) return;
          if (!typed && optional) onCommit(null);
          else if (typed < min) setTyped(value);
        }}
        className="ma-input text-base md:text-sm"
      />
    </div>
  );
}

function Edit({ state }: { state: Draft }) {
  const { choices, plan } = state;
  const id = useId();
  const outline = useQuery(studyQueries.outline(choices.course_id));
  const today = dayKey(new Date());
  const startOn = choices.start_on ?? plan.starts_on;
  const paces = [...new Set([...PACES, ...(choices.minutes ? [choices.minutes] : [])])].sort((a, b) => a - b);
  const change = (part: Partial<StudyPlanChoices>) => state.change(part);

  return (
    <div className="flex flex-col gap-4 pb-2">
      <fieldset className="m-0 border-0 p-0">
        <legend className="ma-label mb-2 p-0">أيام المذاكرة</legend>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((day) => {
            const on = choices.days.includes(day.value);
            // A plan needs a day, so the last one stays.
            const only = on && choices.days.length === 1;
            return (
              <button
                key={day.value}
                type="button"
                aria-pressed={on}
                aria-disabled={only || undefined}
                onClick={() => {
                  if (!only) change({ days: WEEKDAYS.map((entry) => entry.value).filter((value) => (value === day.value ? !on : choices.days.includes(value))) });
                }}
                className={cn("min-h-11 cursor-pointer rounded-ctl border px-3 font-[inherit] text-sm text-fg", on ? "border-fg bg-(--fill-soft) font-semibold ring-1 ring-fg" : "border-line bg-transparent hover:border-fg")}
              >
                {day.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <DateField key={`start-${startOn}`} label="تبدأ" value={startOn} min={today} onCommit={(value) => value && change({ start_on: value })} />
        <DateField
          key={`end-${choices.end_on ?? ""}`}
          label="تنتهي قبل (اختياري)"
          value={choices.end_on ?? ""}
          min={startOn}
          optional
          // With no end there is nothing to work the pace out from.
          onCommit={(value) => change({ end_on: value, ...(value ? {} : { minutes: choices.minutes ?? plan.minutes }) })}
        />
        <div className="ma-field min-w-0">
          <label htmlFor={`${id}-pace`} className="ma-label">
            مدة الجلسة
          </label>
          <select id={`${id}-pace`} className="ma-select" value={choices.minutes ?? ""} onChange={(event) => change({ minutes: event.target.value ? Number(event.target.value) : null })}>
            {choices.end_on || !choices.minutes ? (
              <option value="">{choices.end_on ? "أقل مدة تكفي للموعد" : formatCount(plan.minutes, MINUTE_FORMS)}</option>
            ) : null}
            {paces.map((minutes) => (
              <option key={minutes} value={minutes}>
                {formatCount(minutes, MINUTE_FORMS)}
              </option>
            ))}
          </select>
        </div>
        <div className="ma-field min-w-0">
          <label htmlFor={`${id}-at`} className="ma-label">
            الساعة (اختياري)
          </label>
          <input
            key={choices.at ?? ""}
            id={`${id}-at`}
            type="time"
            defaultValue={choices.at ?? ""}
            onBlur={(event) => {
              const at = event.target.value.slice(0, 5) || null;
              if (at !== (choices.at ?? null)) change({ at });
            }}
            className="ma-input text-base md:text-sm"
          />
        </div>
      </div>

      <div className="ma-field min-w-0">
        <label htmlFor={`${id}-from`} className="ma-label">
          ابدأ من درس
        </label>
        <select
          id={`${id}-from`}
          className="ma-select"
          disabled={!outline.data}
          value={choices.from_lesson_id ?? ""}
          onChange={(event) => change({ from_lesson_id: event.target.value ? Number(event.target.value) : null })}
        >
          <option value="">{outline.isError ? "تعذّر تحميل الدروس" : "أول درس لم تنهه"}</option>
          {outline.data?.units.map((unit) => (
            <optgroup key={unit.unit_id} label={unit.name}>
              {unit.lessons.map((lesson) => (
                <option key={lesson.lesson_id} value={lesson.lesson_id}>
                  {lesson.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <Switch label="جلسات مراجعة" hint="مراجعة قصيرة مع اختبار بعد كل أربع جلسات." checked={choices.reviews} onChange={(reviews) => change({ reviews })} />
        {choices.at ? (
          <Switch label="ذكّرني بالبريد" hint="رسالة قبل كل جلسة بنصف ساعة." checked={choices.reminder} onChange={(reminder) => change({ reminder })} />
        ) : (
          <p className="m-0 text-[13px] leading-5 text-fg-muted">حدّد الساعة لنذكّرك بالبريد قبل كل جلسة.</p>
        )}
      </div>
    </div>
  );
}
