"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, CalendarDays, LoaderCircle, Plus, Target, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { ApiError } from "@/lib/api/client";
import {
  clearLearningPathSchedule,
  learningPathKeys,
  learningPathQueries,
  previewLearningPathSchedule,
  saveLearningPathSchedule,
  type LearningPath,
  type LearningPathPendingSchedule,
  type LearningPathSchedule,
  type LearningPathScheduleRequest,
  type LearningPathScheduleSlot,
  type LearningPathWeekGoal,
} from "@/lib/api/learning-paths";
import { plannerKeys, plannerQueries } from "@/lib/api/planner";
import { cn } from "@/lib/cn";
import { formatCalendarDate, formatDateTime, formatNumber, formatTimeOfDay } from "@/lib/format";

import { dayKey } from "@/features/student-planner/model/calendar";

import { Sheet } from "../../ui/sheet";

/** Sunday first, as the Arab-region week. Values are the backend's (Monday = 0). */
const WEEKDAYS: readonly { value: number; label: string; short: string }[] = [
  { value: 6, label: "الأحد", short: "أحد" },
  { value: 0, label: "الاثنين", short: "اثنين" },
  { value: 1, label: "الثلاثاء", short: "ثلاثاء" },
  { value: 2, label: "الأربعاء", short: "أربعاء" },
  { value: 3, label: "الخميس", short: "خميس" },
  { value: 4, label: "الجمعة", short: "جمعة" },
  { value: 5, label: "السبت", short: "سبت" },
];
const DAY_LABEL = new Map(WEEKDAYS.map((day) => [day.value, day.label]));
const DURATIONS = [30, 45, 60, 90, 120, 150, 180, 240] as const;
const REMINDERS: readonly { value: number | null; label: string }[] = [
  { value: null, label: "بدون تذكير" },
  { value: 0, label: "في موعد الجلسة" },
  { value: 15, label: "قبل 15 دقيقة" },
  { value: 30, label: "قبل 30 دقيقة" },
  { value: 60, label: "قبل ساعة" },
  { value: 120, label: "قبل ساعتين" },
];
const MAX_SLOTS = 14;

export function minutesText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${formatNumber(rest)} دقيقة`;
  const hoursText = hours === 1 ? "ساعة" : hours === 2 ? "ساعتان" : `${formatNumber(hours)} ${hours <= 10 ? "ساعات" : "ساعة"}`;
  return rest === 0 ? hoursText : `${hoursText} و${formatNumber(rest)} دقيقة`;
}

function clockText(hhmm: string): string {
  const [hours, minutes] = hhmm.split(":").map(Number);
  return formatTimeOfDay(new Date(2000, 0, 1, hours || 0, minutes || 0));
}

/** «الأحد والثلاثاء 8:00 م · ساعة ونصف»: slots grouped by time and length. */
export function slotsSummary(slots: readonly LearningPathScheduleSlot[]): string[] {
  const groups = new Map<string, number[]>();
  for (const slot of slots) {
    const key = `${slot.start}|${slot.minutes}`;
    groups.set(key, [...(groups.get(key) ?? []), slot.weekday]);
  }
  const order = (day: number) => (day + 1) % 7; // Sunday first
  return [...groups.entries()].map(([key, days]) => {
    const [start, minutes] = key.split("|");
    const names = days.sort((a, b) => order(a) - order(b)).map((day) => DAY_LABEL.get(day) ?? "");
    const joined = names.length > 1 ? `${names.slice(0, -1).join("، ")} و${names.at(-1)}` : names[0];
    return `${joined} ${clockText(start)} · ${minutesText(Number(minutes))}`;
  });
}

/** The picker's lengths, plus a saved length that isn't one of them (any 15-minute step from 15 to 240 is valid). */
function durationChoices(current: number): number[] {
  return [...new Set<number>([...DURATIONS, current])].sort((a, b) => a - b);
}

/** Three slots on Sunday, Tuesday and Thursday evening, sized to the path's weekly hours. */
function defaultSlots(path: LearningPath): LearningPathScheduleSlot[] {
  const weekly = (path.weekly_hours ?? 3) * 60;
  const target = weekly / 3;
  // The nearest length the duration picker offers, so the select shows what will be saved.
  const each = DURATIONS.filter((m) => m <= 180).reduce((best, m) => (Math.abs(m - target) < Math.abs(best - target) ? m : best), 60);
  return [6, 1, 3].map((weekday) => ({ weekday, start: "20:00", minutes: each }));
}

function requestOf(schedule: LearningPathSchedule): LearningPathScheduleRequest {
  return {
    // Sunday first, as the summary and the weekday picker show them (the server keeps Monday first).
    slots: [...schedule.slots].sort((a, b) => (a.weekday + 1) % 7 - (b.weekday + 1) % 7 || a.start.localeCompare(b.start)),
    starts_on: null,
    session_reminder_minutes: schedule.session_reminder_minutes,
    deadline_reminders: schedule.deadline_reminders,
    weekly_checkin: schedule.weekly_checkin,
    checkin_weekday: schedule.checkin_weekday,
  };
}

function isStarted(path: LearningPath): boolean {
  return path.status === "active" || path.status === "paused";
}

function pendingRequest(pending: LearningPathPendingSchedule): LearningPathScheduleRequest {
  return {
    slots: [...(pending.slots ?? [])].sort((a, b) => ((a.weekday + 1) % 7) - ((b.weekday + 1) % 7) || a.start.localeCompare(b.start)),
    starts_on: null,
    session_reminder_minutes: pending.session_reminder_minutes ?? null,
    deadline_reminders: true,
    weekly_checkin: true,
    checkin_weekday: 5,
  };
}

function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    const message = `${typeof error.details.detail === "string" ? error.details.detail : ""} ${error.message}`;
    if (/does not fit in a year/i.test(message)) return "المسار لا يتسع في سنة بهذه الأوقات؛ أضف وقتًا أسبوعيًا أكثر.";
    if (/overlap/i.test(message)) return "موعدان في اليوم نفسه متداخلان؛ غيّر وقت أحدهما.";
    if (/too many sessions/i.test(message)) return "يحتاج المسار جلسات كثيرة جدًا؛ اجعل كل جلسة أطول.";
  }
  return "تعذّر حساب الجدول الآن؛ حاول مرة أخرى.";
}

/** The week's goal as a bar: minutes done against the goal, with the sessions count. */
export function WeekGoalBar({ week, compact = false }: { week: LearningPathWeekGoal; compact?: boolean }) {
  const ratio = week.goal_minutes > 0 ? Math.min(1, week.done_minutes / week.goal_minutes) : 0;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="inline-flex items-center gap-1.5 font-bold">
          <Target aria-hidden="true" className="size-4 text-accent" />
          هدف هذا الأسبوع
        </span>
        <span className="text-fg-muted">
          {minutesText(week.done_minutes)} من {minutesText(week.goal_minutes)}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="هدف هذا الأسبوع"
        aria-valuemin={0}
        aria-valuemax={week.goal_minutes}
        aria-valuenow={Math.min(week.done_minutes, week.goal_minutes)}
        className="h-2 overflow-hidden rounded-full bg-surface-alt"
      >
        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.round(ratio * 100)}%` }} />
      </div>
      {!compact ? (
        <p className="m-0 text-xs text-fg-muted">
          {formatNumber(week.sessions_done)} من {formatNumber(week.sessions_planned)} جلسات أُنجزت
          {week.missed > 0 ? ` · فاتتك ${formatNumber(week.missed)}` : ""}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The path on the calendar (running paths only): a call to schedule it on weekly study slots, or, once scheduled,
 * the slots, this week's goal, the next session and the actions.
 */
export function ScheduleCard({ path }: { path: LearningPath }) {
  const queryClient = useQueryClient();
  const state = useQuery(learningPathQueries.schedule(path.path_id));
  const [open, setOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const clear = useMutation({
    mutationFn: () => clearLearningPathSchedule(path.path_id),
    onSuccess: () => {
      setConfirmClear(false);
      void queryClient.invalidateQueries({ queryKey: learningPathKeys.all });
      void queryClient.invalidateQueries({ queryKey: plannerKeys.all });
    },
  });

  if (state.isPending) {
    return <div className="h-32 animate-pulse rounded-panel border border-line bg-surface-alt/50" aria-hidden="true" />;
  }
  const schedule = state.data?.schedule ?? null;
  const week = state.data?.week ?? null;
  const next = state.data?.next_session ?? null;

  return (
    <section aria-labelledby="path-schedule-title" className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4">
      <h2 id="path-schedule-title" className="m-0 flex items-center gap-2 text-base font-bold">
        <CalendarClock aria-hidden="true" className="size-5 text-accent" />
        {schedule ? "مسارك في التقويم" : "جدوِل مسارك في التقويم"}
      </h2>
      {schedule ? (
        <>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
            {slotsSummary(schedule.slots).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {week ? <WeekGoalBar week={week} /> : null}
          {next ? (
            <p className="m-0 text-sm">
              <span className="text-fg-muted">الجلسة القادمة: </span>
              {formatDateTime(next.starts_at)} · {next.title}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="soft" onClick={() => setOpen(true)}>
              تعديل الجدول
            </Button>
            <ButtonLink size="sm" variant="ghost" href={routes.studentPlanner(next ? dayKey(new Date(next.starts_at)) : undefined)}>
              <CalendarDays aria-hidden="true" className="size-4" />
              خطة التعلّم
            </ButtonLink>
            {confirmClear ? (
              <Button size="sm" variant="ghost" disabled={clear.isPending} onClick={() => clear.mutate()} className="text-coral">
                {clear.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
                تأكيد إلغاء الجدولة
              </Button>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setConfirmClear(true)}>
                إلغاء الجدولة
              </Button>
            )}
          </div>
          {clear.isError ? (
            <p role="alert" className="m-0 text-sm text-coral">
              تعذّر إلغاء الجدولة؛ حاول مرة أخرى.
            </p>
          ) : null}
        </>
      ) : (
        <>
          <p className="m-0 text-sm text-fg-muted">
            اختر أيام وأوقات تعلّمك، فنوزّع خطوات مسارك على جلسات في تقويمك، ونذكّرك قبل كل جلسة، ونتابع معك هدفك الأسبوعي.
          </p>
          <Button size="sm" onClick={() => setOpen(true)}>
            اختر أوقات تعلّمك
          </Button>
        </>
      )}
      {open ? <ScheduleSheet path={path} current={schedule} onClose={() => setOpen(false)} /> : null}
    </section>
  );
}

/**
 * A suggestion or draft: the weekly slots the planner agent (or the student) chose. Nothing is on the calendar yet;
 * the sessions are added when the path starts (a suggestion: only with «أضف الجلسات إلى تقويمي» ticked).
 */
export function PendingScheduleCard({
  path,
  addToCalendar,
  onAddToCalendar,
}: {
  path: LearningPath;
  addToCalendar: boolean;
  onAddToCalendar: (value: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const pending = path.pending_schedule ?? null;
  // A draft of a scheduled path keeps that path's slots unless it says otherwise.
  const inherited = useQuery({ ...learningPathQueries.schedule(path.supersedes_path_id ?? ""), enabled: Boolean(path.supersedes_path_id) && !pending });
  const drop = useMutation({
    mutationFn: () => clearLearningPathSchedule(path.path_id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: learningPathKeys.all }),
  });
  const slots = pending && !pending.clear ? (pending.slots ?? []) : [];
  const carried = !pending ? (inherited.data?.schedule ?? null) : null;
  const isDraft = path.status === "draft";

  return (
    <section aria-labelledby="path-pending-schedule-title" className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4">
      <h2 id="path-pending-schedule-title" className="m-0 flex items-center gap-2 text-base font-bold">
        <CalendarClock aria-hidden="true" className="size-5 text-accent" />
        أوقات التعلّم في التقويم
      </h2>
      {slots.length > 0 ? (
        <>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
            {slotsSummary(slots).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {pending?.preview ? (
            <p className="m-0 text-xs text-fg-muted">
              {formatNumber(pending.preview.sessions)} جلسة · {minutesText(pending.preview.weekly_minutes)} أسبوعيًا
              {pending.preview.finish ? ` · ينتهي المسار ${formatCalendarDate(pending.preview.finish)}` : ""}
            </p>
          ) : null}
          {pending?.session_reminder_minutes ? (
            <p className="m-0 text-xs text-fg-muted">تذكير قبل كل جلسة بـ{minutesText(pending.session_reminder_minutes)}.</p>
          ) : null}
          {path.status === "proposed" ? (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={addToCalendar} onChange={(event) => onAddToCalendar(event.target.checked)} />
              <span>أضف الجلسات إلى تقويمي عند بدء المسار، مع التذكيرات.</span>
            </label>
          ) : (
            <p className="m-0 text-sm text-fg-muted">تُضاف هذه الجلسات إلى تقويمك عند استبدال مسارك الحالي بهذه النسخة.</p>
          )}
        </>
      ) : carried ? (
        <>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
            {slotsSummary(carried.slots).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="m-0 text-sm text-fg-muted">أوقاتك الحالية تنتقل مع هذه النسخة إن استبدلت بها مسارك.</p>
        </>
      ) : (
        <p className="m-0 text-sm text-fg-muted">
          {pending?.clear && isDraft
            ? "ستبدأ هذه النسخة بدون جلسات مؤقتة؛ تظهر خطواتها في خطة التعلّم طوال أيامها."
            : "اختر أيام وأوقات تعلّمك، فنوزّع خطوات المسار على جلسات في تقويمك عند بدئه، مع التذكيرات."}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={slots.length > 0 || carried ? "soft" : "primary"} onClick={() => setOpen(true)}>
          {slots.length > 0 || carried ? "تعديل الأوقات" : "اختر أوقات تعلّمك"}
        </Button>
        {slots.length > 0 || (isDraft && carried) ? (
          <Button size="sm" variant="ghost" disabled={drop.isPending} onClick={() => drop.mutate()}>
            {drop.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
            بدون جلسات
          </Button>
        ) : null}
      </div>
      {open ? (
        <ScheduleSheet
          path={path}
          current={null}
          pending={slots.length > 0 ? pending : carried ? { clear: false, slots: carried.slots, session_reminder_minutes: carried.session_reminder_minutes } : null}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </section>
  );
}

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** «أوقات تعلّمك»: weekly slots, start date and reminders, with a live preview of the sessions and the finish date. */
export function ScheduleSheet({
  path,
  current,
  pending = null,
  onClose,
}: {
  path: LearningPath;
  current: LearningPathSchedule | null;
  /** A suggestion or draft: the slots it carries (saving keeps them on the path until it starts). */
  pending?: LearningPathPendingSchedule | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const settings = useQuery(plannerQueries.settings());
  const started = isStarted(path);
  const initial = current ? requestOf(current) : pending && !pending.clear && pending.slots?.length ? pendingRequest(pending) : null;
  const [slots, setSlots] = useState<LearningPathScheduleSlot[]>(initial?.slots ?? defaultSlots(path));
  const [startsOn, setStartsOn] = useState(dayKey(new Date()));
  const [reminder, setReminder] = useState<number | null>(initial ? (initial.session_reminder_minutes ?? null) : 30);
  const [deadlines, setDeadlines] = useState(initial?.deadline_reminders ?? true);
  const [checkin, setCheckin] = useState(initial?.weekly_checkin ?? true);

  const body = useMemo<LearningPathScheduleRequest>(
    () => ({
      slots,
      starts_on: startsOn || null,
      session_reminder_minutes: reminder,
      deadline_reminders: deadlines,
      weekly_checkin: checkin,
      checkin_weekday: initial?.checkin_weekday ?? 5,
    }),
    [slots, startsOn, reminder, deadlines, checkin, initial?.checkin_weekday],
  );
  const debounced = useDebounced(body, 400);
  const preview = useQuery({
    queryKey: [...learningPathKeys.schedule(path.path_id), "preview", debounced],
    queryFn: ({ signal }) => previewLearningPathSchedule(path.path_id, debounced, signal),
    enabled: debounced.slots.length > 0,
    placeholderData: keepPreviousData,
    retry: false,
  });
  const save = useMutation({
    mutationFn: () => saveLearningPathSchedule(path.path_id, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: learningPathKeys.all });
      void queryClient.invalidateQueries({ queryKey: plannerKeys.all });
      onClose();
    },
  });

  const weekly = slots.reduce((total, slot) => total + slot.minutes, 0);
  const update = (index: number, change: Partial<LearningPathScheduleSlot>) =>
    setSlots((list) => list.map((slot, i) => (i === index ? { ...slot, ...change } : slot)));
  const field = "ma-input w-auto";

  return (
    <Sheet
      open
      onClose={onClose}
      title="أوقات تعلّمك"
      footer={
        <div className="flex flex-col gap-2">
          {save.isError ? (
            <p role="alert" className="m-0 text-sm text-coral">
              {errorText(save.error)}
            </p>
          ) : null}
          <Button disabled={slots.length === 0 || save.isPending || preview.isError} onClick={() => save.mutate()}>
            {save.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
            {!started ? "احفظ أوقات التعلّم" : current ? "حفظ الجدول الجديد" : "أضف الجلسات إلى تقويمي"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 text-sm font-bold">مواعيد التعلّم الأسبوعية</legend>
          {slots.map((slot, index) => (
            <div key={index} className="flex flex-wrap items-center gap-2 rounded-panel border border-line p-2">
              <label className="sr-only" htmlFor={`slot-day-${index}`}>
                اليوم
              </label>
              <select id={`slot-day-${index}`} className={field} value={slot.weekday} onChange={(e) => update(index, { weekday: Number(e.target.value) })}>
                {WEEKDAYS.map((day) => (
                  <option key={day.value} value={day.value}>
                    {day.label}
                  </option>
                ))}
              </select>
              <label className="sr-only" htmlFor={`slot-time-${index}`}>
                وقت البدء
              </label>
              <input
                id={`slot-time-${index}`}
                type="time"
                className={field}
                value={slot.start}
                onChange={(e) => e.target.value && update(index, { start: e.target.value.slice(0, 5) })}
              />
              <label className="sr-only" htmlFor={`slot-length-${index}`}>
                مدة الجلسة
              </label>
              <select id={`slot-length-${index}`} className={field} value={slot.minutes} onChange={(e) => update(index, { minutes: Number(e.target.value) })}>
                {durationChoices(slot.minutes).map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutesText(minutes)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label={`حذف موعد ${DAY_LABEL.get(slot.weekday) ?? ""}`}
                disabled={slots.length === 1}
                onClick={() => setSlots((list) => list.filter((_, i) => i !== index))}
                className="ms-auto grid size-9 cursor-pointer place-items-center rounded-full text-fg-muted hover:text-coral disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </button>
            </div>
          ))}
          <Button
            variant="ghost"
            size="sm"
            className="self-start"
            disabled={slots.length >= MAX_SLOTS}
            onClick={() => setSlots((list) => [...list, { weekday: 5, start: list.at(-1)?.start ?? "20:00", minutes: list.at(-1)?.minutes ?? 60 }])}
          >
            <Plus aria-hidden="true" className="size-4" />
            إضافة موعد
          </Button>
          <p className="m-0 text-xs text-fg-muted">
            هدفك الأسبوعي: {minutesText(weekly)} في {formatNumber(slots.length)} جلسات
            {settings.data ? ` · بتوقيت ${settings.data.timezone_name}` : ""}
          </p>
        </fieldset>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-bold">ابدأ من</span>
            <input type="date" className={field} value={startsOn} min={dayKey(new Date())} onChange={(e) => setStartsOn(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-bold">التذكير بكل جلسة</span>
            <select className={field} value={reminder ?? ""} onChange={(e) => setReminder(e.target.value === "" ? null : Number(e.target.value))}>
              {REMINDERS.map((option) => (
                <option key={option.label} value={option.value ?? ""}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-col gap-2 text-sm">
          <label className="flex cursor-pointer items-start gap-2">
            <input type="checkbox" className="mt-1 size-4 accent-accent" checked={deadlines} onChange={(e) => setDeadlines(e.target.checked)} />
            <span>
              <strong>تذكير قبل نهاية كل خطوة</strong>
              <span className="block text-fg-muted">رسالة قبل يومين من الموعد النهائي لكل دورة، إن لم تكملها.</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-2">
            <input type="checkbox" className="mt-1 size-4 accent-accent" checked={checkin} onChange={(e) => setCheckin(e.target.checked)} />
            <span>
              <strong>متابعة أسبوعية لهدفك</strong>
              <span className="block text-fg-muted">مساء كل سبت: ما أنجزته من هدف الأسبوع وجلساتك القادمة.</span>
            </span>
          </label>
        </div>

        <SchedulePreview preview={preview} />
      </div>
    </Sheet>
  );
}

function SchedulePreview({ preview }: { preview: ReturnType<typeof useQuery<Awaited<ReturnType<typeof previewLearningPathSchedule>>>> }) {
  if (preview.isError) {
    return (
      <p role="alert" className="m-0 rounded-panel border border-coral/40 p-3 text-sm text-coral">
        {errorText(preview.error)}
      </p>
    );
  }
  const data = preview.data;
  if (!data) {
    return <div className="h-24 animate-pulse rounded-panel bg-surface-alt/60" aria-hidden="true" />;
  }
  return (
    <section aria-label="معاينة الجدول" aria-live="polite" className={cn("flex flex-col gap-2 rounded-panel border border-line bg-surface-alt/40 p-3", preview.isFetching && "opacity-70")}>
      <p className="m-0 text-sm font-bold">
        {formatNumber(data.sessions)} جلسة · {minutesText(data.weekly_minutes)} أسبوعيًا
        {data.finish ? ` · ينتهي المسار ${formatCalendarDate(data.finish)}` : ""}
      </p>
      {data.warnings.some((warning) => warning.code === "later_finish") ? (
        <p className="m-0 text-xs text-coral">بهذه الأوقات ينتهي المسار بعد موعده المخطّط؛ أضف وقتًا إن أردت الالتزام به.</p>
      ) : null}
      <ol className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
        {data.first_sessions.map((session) => (
          <li key={`${session.step_id}-${session.number}-${session.starts_at}`} className="flex justify-between gap-2">
            <span className="truncate">
              {session.title}
              {session.of > 1 ? <span className="text-fg-muted"> ({formatNumber(session.number)}/{formatNumber(session.of)})</span> : null}
            </span>
            <span className="shrink-0 text-fg-muted">{session.all_day ? formatCalendarDate(session.starts_at.slice(0, 10)) : formatDateTime(session.starts_at)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
