import type { Cohort } from "@/lib/api/live-diplomas";

// The server opens a cohort within a minute of its time; past this, the opening is held back (e.g. no seats).
const LATE_MS = 5 * 60_000;

/** The next cohort whose registration opens on a date (soonest first), or undefined when none is scheduled. */
export function nextOpening<T extends Pick<Cohort, "enrollment_opens_at">>(cohorts: readonly T[], now: number): T | undefined {
  const time = (cohort: T) => Date.parse(cohort.enrollment_opens_at ?? "");
  return cohorts.filter((cohort) => time(cohort) > now - LATE_MS).sort((a, b) => time(a) - time(b))[0];
}

/** "5 يناير 2027 في 7:00 م (بتوقيت مكة)", in the cohort's own timezone. */
export function formatMoment(iso: string, timeZone: string, zoneLabel?: string): string {
  const date = new Date(iso);
  const locale = "ar-u-nu-latn";
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone }).format(date);
  const time = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone }).format(date);
  const zone =
    zoneLabel ??
    (timeZone === "Asia/Riyadh"
      ? "بتوقيت مكة"
      : new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: "long" }).formatToParts(date).find((part) => part.type === "timeZoneName")?.value);
  return `${day} في ${time}${zone ? ` (${zone})` : ""}`;
}
