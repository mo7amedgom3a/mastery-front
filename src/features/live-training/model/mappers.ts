import { routes } from "@/config/routes";
import { formatCount, toPlainText } from "@/lib/format";
import { toPricing } from "@/lib/pricing";
import { hostedVideoUrl } from "@/lib/hosted-video";
import { youtubeEmbedUrl, youtubeId } from "@/lib/youtube";

import { detailCopy } from "../content/copy";
import type { BrandColor } from "@/components/ui/brand-colors";
import type { LiveDiploma } from "@/lib/api/live-diplomas";

import { formatMoment, isUndated, nextOpening } from "./enrollment-window";
import type { CohortRecordingDto, CohortRecordingVM, LiveTrainingDetailDto, LiveTrainingDetailVM, LiveTrainingDetailsDto, LiveTrainingDto, LiveTrainingVM } from "./types";

// Arabic copy with Latin digits, like `lib/format`.
const LOCALE = "ar-u-nu-latn";

const DAY_FORMS = { one: "يوم تدريبي واحد", two: "يومان تدريبيان", few: "أيام تدريبية", many: "يوماً تدريبياً" };

// Wall-clock times carry no date or zone: format them as UTC so nothing shifts.
const clockFormatter = new Intl.DateTimeFormat(LOCALE, { hour: "numeric", minute: "2-digit", timeZone: "UTC" });

/** The storefront-owned marketing object carried by `LiveDiploma.marketing`. */
type Marketing = {
  title_en?: string | null;
  subtitle?: string | null;
  summary?: string | null;
  cover_image?: string | null;
  hero_image?: string | null;
  trainer?: { name?: string; title?: string | null; image?: string | null };
  timezone_label?: string | null;
  location?: string | null;
  certificate?: string | null;
  price_sar?: number | null;
  intro_video_youtube_id?: string | null;
  intro_video_url?: string | null;
  highlights?: string[];
  style?: BrandColor;
  featured?: boolean;
  whatsapp?: string | null;
  details?: LiveTrainingDetailsDto;
  layout?: string | null;
};

const EMPTY_DETAILS: LiveTrainingDetailsDto = {
  about: { title: "", paragraphs: [] },
  objectives: [],
  audience: { lead: "", items: [] },
  axes: { title: "", lead: "", items: [] },
  activities: { lead: "", groups: [] },
  method: [],
  trainer_bio: { credentials: [], roles: "", paragraphs: [] },
  features: [],
  certificates: [],
  faqs: [],
  whatsapp: null,
};

/** "19:30" → "7:30 م"; null when the value isn't HH:mm. */
function formatWallClock(value: string): string | null {
  const match = value.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  return match ? clockFormatter.format(Date.UTC(1970, 0, 1, Number(match[1]), Number(match[2]))) : null;
}

/** "2026-12-14T19:30:00+03:00" → "19:30" in the diploma's own timezone. */
function toHHMM(iso: string | undefined, timezone: string): string {
  if (!iso) return "00:00";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "00:00";
  const parts = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: timezone,
  }).formatToParts(date);
  const hour = parts.find((part) => part.type === "hour")?.value ?? "00";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";
  return `${hour}:${minute}`;
}

/** "5–10 أكتوبر 2026", in the training's own timezone so every visitor sees the same days. */
function formatDateRange(startsAt: string, endsAt: string, timeZone: string): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  const formatter = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long", year: "numeric", timeZone });
  return end > start ? formatter.formatRange(start, end) : formatter.format(start);
}

function formatSessionTime(dto: LiveTrainingDto): string {
  const start = formatWallClock(dto.session_start);
  const end = formatWallClock(dto.session_end);
  // Dates imported from the LMS carry no hours: a whole day, or midnight twice, until a cohort sets them.
  const wholeDay = dto.session_start === "00:00" && dto.session_end === "23:59";
  if (wholeDay || dto.session_start === dto.session_end) return detailCopy.timeTba;
  const window = start && end ? `${start} – ${end}` : (start ?? "");
  return `${window} (${dto.timezone_label})`.trim();
}

/** Upcoming, still running at `now`, or still taking registrations after its last session (staff decide when to close it). */
export function isOpen(dto: LiveTrainingDto, now: number): boolean {
  const end = Date.parse(dto.ends_at);
  return dto.scheduled || (Number.isFinite(end) && end > now);
}

/**
 * Storefront order, the same rule as the backend's `live_order`: upcoming first (soonest start
 * first), then running (soonest end first), then ended (most recent first). One whose sessions ended but that still
 * takes registrations comes last of the running.
 */
export function byLiveOrder(now: number): (a: LiveTrainingDto, b: LiveTrainingDto) => number {
  const key = (dto: LiveTrainingDto): [number, number] => {
    const start = Date.parse(dto.starts_at);
    const end = Date.parse(dto.ends_at);
    if (Number.isFinite(end) && end <= now && dto.scheduled) return [1, Number.MAX_SAFE_INTEGER];
    if (Number.isFinite(end) && end <= now) return [2, -(Number.isFinite(start) ? start : end)];
    if (Number.isFinite(start) && start <= now) return [1, Number.isFinite(end) ? end : Number.MAX_SAFE_INTEGER];
    return [0, Number.isFinite(start) ? start : Number.MAX_SAFE_INTEGER];
  };
  return (a, b) => {
    const [groupA, timeA] = key(a);
    const [groupB, timeB] = key(b);
    return groupA - groupB || timeA - timeB;
  };
}

/** Stable numeric id from the slug (used only as a React key). */
function slugId(slug: string): number {
  let hash = 7;
  for (let i = 0; i < slug.length; i += 1) hash = (hash * 31 + slug.charCodeAt(i)) % 1_000_000;
  return hash;
}

type ScheduleSlot = { starts_at?: string; ends_at?: string; title?: string; slot_number?: number };

/** The last session end (ISO) from the schedule, else the latest cohort end, else the start. */
function lastEndsAt(diploma: LiveDiploma): string {
  const schedule = (diploma.schedule ?? []) as ScheduleSlot[];
  const scheduleEnds = schedule
    .map((slot) => slot.ends_at)
    .filter((value): value is string => typeof value === "string" && value.length > 0)
    .sort();
  if (scheduleEnds.length > 0) return scheduleEnds[scheduleEnds.length - 1];
  const cohortEnds = (diploma.cohorts ?? []).map((cohort) => cohort.ends_at).filter(Boolean).sort();
  return cohortEnds[cohortEnds.length - 1] ?? diploma.starts_at ?? "";
}

/** The open cohort buyers can pay for now: the one whose version the page shows, else the soonest; undefined when none is open. */
function scheduledCohort(diploma: LiveDiploma) {
  const open = (diploma.cohorts ?? []).filter((cohort) => cohort.can_enroll);
  return open.find((cohort) => cohort.cohort_id === diploma.page_cohort_id)
    ?? open.sort((a, b) => Number(isUndated(a)) - Number(isUndated(b)) || Date.parse(a.starts_at) - Date.parse(b.starts_at))[0];
}

/**
 * The cohort the main page is about: one on sale (`scheduledCohort`), else the next to open. The page's own version can
 * be of a cohort that is full or past its deadline; then the page is read again as this cohort's (`getLiveTrainingDetailDto`).
 */
export function offeredCohort(diploma: LiveDiploma) {
  return scheduledCohort(diploma) ?? nextOpening(diploma.cohorts ?? [], Date.now());
}

/** Cohort label, e.g. "الدفعة 21": the cohort buyers can join now, or the next to open; none otherwise. */
function cohortLabel(cohort: ReturnType<typeof scheduledCohort>): string | null {
  return cohort && cohort.cohort_number > 0 ? `الدفعة ${cohort.cohort_number}` : null;
}

/** Maps a backend `LiveDiploma` (+ its `marketing` object) to the storefront DTO. `ownCohort`: that cohort's own page. */
export function fromLiveDiploma(diploma: LiveDiploma, ownCohort?: number): LiveTrainingDetailDto {
  const marketing = (diploma.marketing ?? {}) as Marketing;
  // Until the page has its own trainer copy, the trainers assigned to the product lead it.
  const assigned = diploma.trainers ?? [];
  const trainer = marketing.trainer ?? {
    name: assigned.length > 0 ? assigned.map((person) => person.name).join(" · ") : undefined,
    title: assigned.length === 1 ? assigned[0].headline : null,
  };
  const timezone = diploma.timezone_name;
  // An open cohort's own dates win over the product's (possibly stale) start.
  const open = scheduledCohort(diploma);
  const upcoming = open ? undefined : nextOpening(diploma.cohorts ?? [], Date.now());
  // A cohort's own page keeps its dates and number after registration closes.
  const own = ownCohort ? (diploma.cohorts ?? []).find((item) => item.cohort_number === ownCohort) : undefined;
  const cohort = own ?? open ?? upcoming;
  // Lists have one version per diploma. When it isn't this cohort's, its own title, price and files go with its dates.
  const other = cohort && diploma.page_cohort_id && cohort.cohort_id !== diploma.page_cohort_id && cohort.price_usd != null ? cohort : null;
  // Dates the team hasn't approved go nowhere: not on the page, in search results or in the order of the list.
  const undated = isUndated(cohort);
  const startsAt = undated ? "" : (cohort?.starts_at ?? diploma.starts_at ?? "");
  const endsAt = undated ? "" : (cohort?.ends_at ?? lastEndsAt(diploma));
  const schedule = (undated ? [] : (diploma.schedule ?? [])) as ScheduleSlot[];
  const lastSlot = schedule[schedule.length - 1];
  // Cohort dates imported from the LMS start at midnight, with no hour: the first session has it.
  const startClock = toHHMM(startsAt, timezone);
  const sessionStart = startClock === "00:00" ? toHHMM(schedule[0]?.starts_at, timezone) : startClock;

  return {
    id: slugId(diploma.slug),
    slug: diploma.slug,
    catalog_slug: diploma.slug,
    title: other?.page_title ?? diploma.title,
    title_en: marketing.title_en ?? null,
    subtitle: marketing.subtitle ?? toPlainText(diploma.short_description, 240),
    summary: marketing.summary ?? null,
    cohort_label: cohortLabel(cohort),
    cover_image: other?.image_url ?? marketing.cover_image ?? diploma.image_url ?? null,
    hero_image: marketing.hero_image ?? trainer.image ?? null,
    trainer: {
      name: trainer.name ?? "ماستري أكاديمي",
      title: trainer.title ?? null,
      image: trainer.image ?? null,
    },
    scheduled: open !== undefined,
    dated: cohort !== undefined && !undated,
    own_cohort: ownCohort ?? null,
    opens_at: upcoming?.enrollment_opens_at ?? null,
    starts_at: startsAt,
    ends_at: endsAt,
    sessions_count: diploma.session_count ?? schedule.length,
    session_start: sessionStart,
    session_end: toHHMM(lastSlot?.ends_at ?? endsAt, timezone),
    timezone,
    timezone_label: marketing.timezone_label ?? "بتوقيت مكة",
    location: marketing.location ?? "أونلاين (بث مباشر)",
    certificate: marketing.certificate ?? null,
    price: { usd: Number(other?.price_usd ?? diploma.price_usd), sar: other ? null : (marketing.price_sar ?? null) },
    intro_video_youtube_id: youtubeId(marketing.intro_video_youtube_id) ?? marketing.intro_video_youtube_id ?? null,
    intro_video_url: hostedVideoUrl(marketing.intro_video_url),
    brochure_url: (other ? other.brochure_url : diploma.brochure_url) ?? null,
    highlights: marketing.highlights ?? [],
    style: marketing.style ?? "coral",
    featured: marketing.featured ?? false,
    details: marketing.details ?? EMPTY_DETAILS,
    layout: marketing.layout === "masterclass" ? "masterclass" : "standard",
    whatsapp: marketing.whatsapp ?? null,
    recordings: (diploma.recordings ?? []).map((item) => ({
      cohort: item.cohort_number,
      title: item.title,
      slug: item.slug,
      product_type: item.product_type,
      price_usd: item.price_usd != null ? Number(item.price_usd) : null,
      image: item.image_url ?? null,
      access_days: item.access_duration_days ?? null,
    })),
    readme: diploma.readme?.trim() ? diploma.readme : null,
  };
}

/** The list item: everything but the long-form page content. */
export function toListItem(dto: LiveTrainingDetailDto): LiveTrainingDto {
  const item: Partial<LiveTrainingDetailDto> = { ...dto };
  delete item.details;
  delete item.readme;
  delete item.layout;
  delete item.whatsapp;
  delete item.own_cohort;
  delete item.recordings;
  return item as LiveTrainingDto;
}

export function toLiveTrainingVM(dto: LiveTrainingDto): LiveTrainingVM {
  return {
    id: dto.id,
    title: dto.title,
    titleEn: dto.title_en,
    catalogSlug: dto.catalog_slug,
    subtitle: dto.subtitle,
    summary: dto.summary,
    cohort: dto.cohort_label,
    coverImage: dto.cover_image,
    heroImage: dto.hero_image ?? dto.trainer.image,
    trainerName: dto.trainer.name,
    trainerTitle: dto.trainer.title,
    dateRange: dto.dated ? formatDateRange(dto.starts_at, dto.ends_at, dto.timezone) : detailCopy.dateTba,
    scheduled: dto.scheduled,
    opensAt: dto.opens_at ? formatMoment(dto.opens_at, dto.timezone, dto.timezone_label) : null,
    sessions: dto.sessions_count > 0 ? formatCount(dto.sessions_count, DAY_FORMS) : "",
    sessionTime: formatSessionTime(dto),
    location: dto.location,
    certificate: dto.certificate,
    price: toPricing(dto.price.usd, null, null, { type: "live_diploma", slug: dto.catalog_slug }),
    priceAmount: dto.price.usd,
    priceSar: dto.price.sar,
    timezone: dto.timezone,
    startsAt: dto.starts_at,
    endsAt: dto.ends_at,
    trailerEmbedUrl:
      dto.intro_video_url ??
      (dto.intro_video_youtube_id ? youtubeEmbedUrl(encodeURIComponent(dto.intro_video_youtube_id)) : null),
    brochureUrl: dto.brochure_url,
    highlights: dto.highlights,
    color: dto.style,
    featured: dto.featured,
    href: routes.liveTraining(dto.slug),
  };
}

const ACCESS_DAY_FORMS = { one: "يوم واحد", two: "يومين", few: "أيام", many: "يوماً" };

/** A recording's card; null when it has no price or no page to buy it on. */
function toRecordingVM(dto: CohortRecordingDto): CohortRecordingVM | null {
  const match = /^(course|diploma)-([1-9]\d{0,9})$/.exec(dto.slug);
  if (!match || !dto.price_usd) return null;
  const id = Number(match[2]);
  return {
    label: `تسجيل الدفعة ${dto.cohort}`,
    title: dto.title,
    image: dto.image,
    price: toPricing(dto.price_usd, null, null, { type: dto.product_type, slug: dto.slug }),
    access: !dto.access_days ? null : dto.access_days === 365 ? "وصول لمدة سنة كاملة" : `وصول لمدة ${formatCount(dto.access_days, ACCESS_DAY_FORMS)}`,
    href: match[1] === "diploma" ? routes.diploma(id) : routes.course(id),
  };
}

export function toLiveTrainingDetailVM(dto: LiveTrainingDetailDto): LiveTrainingDetailVM {
  const digits = (dto.whatsapp ?? dto.details.whatsapp)?.replace(/\D/g, "") ?? "";
  return {
    ...toLiveTrainingVM(dto),
    ownCohort: dto.own_cohort,
    recordings: dto.recordings.map(toRecordingVM).filter((item) => item !== null),
    details: dto.details,
    layout: dto.layout,
    readme: dto.readme,
    whatsappHref: digits ? `https://wa.me/${digits}` : null,
    whatsappLabel: digits ? `+${digits}` : null,
  };
}
