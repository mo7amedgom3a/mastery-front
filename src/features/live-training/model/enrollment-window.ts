import type { Cohort } from "@/lib/api/live-diplomas";

import { detailCopy } from "../content/copy";

// The server opens a cohort within a minute of its time; past this, the opening is held back (e.g. no seats).
const LATE_MS = 5 * 60_000;

const LOCALE = "ar-u-nu-latn";

/** The next cohort whose registration opens on a date (soonest first), or undefined when none is scheduled. */
export function nextOpening<T extends Pick<Cohort, "enrollment_opens_at">>(cohorts: readonly T[], now: number): T | undefined {
  const time = (cohort: T) => Date.parse(cohort.enrollment_opens_at ?? "");
  return cohorts.filter((cohort) => time(cohort) > now - LATE_MS).sort((a, b) => time(a) - time(b))[0];
}

/** The team hasn't approved this cohort's dates: the ones it has are what staff expect, never shown. */
export function isUndated(cohort: { dates_confirmed?: boolean } | undefined): boolean {
  return cohort?.dates_confirmed === false;
}

/** "5–10 أكتوبر 2026" in the cohort's own timezone, or «الموعد يُعلن قريباً» until its dates are approved. */
export function formatDateRange(cohort: Pick<Cohort, "starts_at" | "ends_at" | "timezone_name"> & { dates_confirmed?: boolean }): string {
  if (isUndated(cohort)) return detailCopy.dateTba;
  const formatter = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long", year: "numeric", timeZone: cohort.timezone_name });
  const start = new Date(cohort.starts_at);
  const end = new Date(cohort.ends_at);
  return end > start ? formatter.formatRange(start, end) : formatter.format(start);
}

/** "الاثنين 1 فبراير" in the cohort's own timezone. */
export function formatSessionDay(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, { weekday: "long", day: "numeric", month: "long", timeZone }).format(new Date(iso));
}

/** "من 7:00 م إلى 9:30 م (بتوقيت مكة)" in the cohort's own timezone. */
export function formatHours(session: { starts_at: string; ends_at: string }, timeZone: string): string {
  const time = new Intl.DateTimeFormat(LOCALE, { hour: "numeric", minute: "2-digit", timeZone });
  const zone = zoneName(new Date(session.starts_at), timeZone);
  return `من ${time.format(new Date(session.starts_at))} إلى ${time.format(new Date(session.ends_at))}${zone ? ` (${zone})` : ""}`;
}

function zoneName(date: Date, timeZone: string): string | undefined {
  if (timeZone === "Asia/Riyadh") return "بتوقيت مكة";
  return new Intl.DateTimeFormat(LOCALE, { timeZone, timeZoneName: "long" }).formatToParts(date).find((part) => part.type === "timeZoneName")?.value;
}

/** "5 يناير 2027 في 7:00 م (بتوقيت مكة)", in the cohort's own timezone. */
export function formatMoment(iso: string, timeZone: string, zoneLabel?: string): string {
  const date = new Date(iso);
  const day = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long", year: "numeric", timeZone }).format(date);
  const time = new Intl.DateTimeFormat(LOCALE, { hour: "numeric", minute: "2-digit", timeZone }).format(date);
  const zone = zoneLabel ?? zoneName(date, timeZone);
  return `${day} في ${time}${zone ? ` (${zone})` : ""}`;
}
