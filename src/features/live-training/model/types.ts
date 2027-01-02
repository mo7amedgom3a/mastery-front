import type { Route } from "next";

import type { BrandColor } from "@/components/ui/brand-colors";
import type { Pricing } from "@/lib/pricing";

/**
 * A live (streamed) training, sourced from the backend `catalog/live-diplomas` API. The page slug is
 * the backend diploma slug; the storefront-only marketing fields (trainer, hero art, copy, sections)
 * come from the diploma's `marketing` object.
 */
export type LiveTrainingDto = {
  id: number;
  /** Page URL slug, equal to the backend diploma slug. */
  slug: string;
  /** Backend live-diploma slug (`/api/v1/catalog/live-diplomas/{slug}`) for cohorts, waitlist and purchase. */
  catalog_slug: string;
  title: string;
  /** English programme name, e.g. "Sales Mastery Professional". */
  title_en: string | null;
  subtitle: string | null;
  summary: string | null;
  /** Cohort label, e.g. "الدفعة 21". */
  cohort_label: string | null;
  /** 16:9 promo artwork (cards, social). */
  cover_image: string | null;
  /** Transparent portrait cutout of the lead trainer (spotlight banner). */
  hero_image: string | null;
  trainer: {
    name: string;
    title: string | null;
    image: string | null;
  };
  /**
   * A cohort is open: buyers pick it and pay, also before its date is announced (`dated` false). False = none is
   * open; learners register (the waitlist) and are emailed when the next cohort opens.
   */
  scheduled: boolean;
  /** The dates are a real cohort's, approved by the team (else `starts_at`/`ends_at` say nothing): one on sale, opening on a date, or the one whose own page this is. */
  dated: boolean;
  /** No cohort is open, but the next one's registration opens then (ISO 8601); its dates are `starts_at`/`ends_at`. */
  opens_at: string | null;
  /** ISO 8601 with offset: first session start. */
  starts_at: string;
  /** ISO 8601 with offset: last session end. */
  ends_at: string;
  sessions_count: number;
  /** Daily session window, 24h "HH:mm" in `timezone`. */
  session_start: string;
  session_end: string;
  /** IANA zone the dates and session times are written in. */
  timezone: string;
  /** How the zone is named to learners, e.g. "بتوقيت مكة". */
  timezone_label: string;
  location: string;
  certificate: string | null;
  price: {
    usd: number;
    sar: number | null;
  };
  /** YouTube video id of the trailer. */
  intro_video_youtube_id: string | null;
  /** The trailer as a video staff uploaded to our media bucket; it wins over the YouTube one. */
  intro_video_url: string | null;
  brochure_url: string | null;
  highlights: string[];
  /** Storefront brand field behind the trainer cutout and cards. */
  style: BrandColor;
  /** Rotate this diploma into the landing spotlight carousel. */
  featured: boolean;
};

/** A labelled point, e.g. an objective ("الفهم: …") or a feature. */
export type LabelledTextDto = { label: string; text: string };

/** Long-form page content: what the diploma's `marketing.details` adds to the list item. */
export type LiveTrainingDetailsDto = {
  about: { title: string; paragraphs: string[] };
  objectives: LabelledTextDto[];
  audience: { lead: string; items: string[] };
  axes: {
    title: string;
    lead: string;
    items: { title: string; title_en: string; text: string }[];
  };
  activities: { lead: string; groups: { title: string; items: string[] }[] };
  method: LabelledTextDto[];
  trainer_bio: { credentials: string[]; roles: string; paragraphs: string[] };
  features: LabelledTextDto[];
  certificates: { title: string; text: string }[];
  faqs: { question: string; answer: string }[];
  whatsapp: string | null;
};

/** Page design: the standard live page, or the cinematic masterclass (`marketing.layout`, set in the admin). */
export type LiveLayout = "standard" | "masterclass";

export type CohortRecordingDto = { cohort: number; title: string; slug: string; product_type: string; price_usd: number | null; image: string | null; access_days: number | null };

export type LiveTrainingDetailDto = LiveTrainingDto & {
  details: LiveTrainingDetailsDto;
  layout: LiveLayout;
  /** Set on `/live/{slug}/{number}`: the cohort this page is about, on sale or not. */
  own_cohort: number | null;
  /** `marketing.whatsapp`: the page's WhatsApp number (wins over `details.whatsapp`). */
  whatsapp: string | null;
  /** Recordings of earlier cohorts on sale, each a program of its own; newest cohort first. */
  recordings: CohortRecordingDto[];
  /** Saved page README (markdown with `:::` card elements); replaces `details` when set. */
  readme: string | null;
};

/** What the spotlight banner and the `/live` cards render. Mapped in `mappers.ts`. */
export type LiveTrainingVM = {
  id: number;
  title: string;
  titleEn: string | null;
  /** Backend live-diploma slug for cohorts, waitlist and purchase. */
  catalogSlug: string;
  subtitle: string | null;
  summary: string | null;
  cohort: string | null;
  coverImage: string | null;
  heroImage: string | null;
  trainerName: string;
  trainerTitle: string | null;
  /** "5–10 أكتوبر 2026", or «الموعد يُعلن قريباً» when no cohort is scheduled. */
  dateRange: string;
  /** An open cohort exists (pay), else learners register for the next one. */
  scheduled: boolean;
  /** When the next cohort's registration opens, ready to read; null when one is open or none is scheduled. */
  opensAt: string | null;
  /** "5 أيام تدريبية". */
  sessions: string;
  /** "7:30 م – 10:00 م (بتوقيت مكة)". */
  sessionTime: string;
  location: string;
  certificate: string | null;
  price: Pricing;
  /** USD amount, for structured data. */
  priceAmount: number;
  priceSar: number | null;
  /** IANA zone the dates are written in. */
  timezone: string;
  /** ISO start of the first session and end of the last (structured data). */
  startsAt: string;
  endsAt: string;
  trailerEmbedUrl: string | null;
  brochureUrl: string | null;
  highlights: string[];
  /** Solid field behind the trainer cutout. */
  color: BrandColor;
  /** Rotate this diploma into the landing spotlight carousel. */
  featured: boolean;
  /** The training's page on this site. */
  href: Route;
};

/** The recording of an earlier cohort, sold on its own page. */
export type CohortRecordingVM = {
  /** «تسجيل الدفعة 22». */
  label: string;
  title: string;
  image: string | null;
  price: Pricing;
  /** "وصول لمدة 365 يوماً"; null when it never ends. */
  access: string | null;
  href: Route;
};

export type LiveTrainingDetailVM = LiveTrainingVM & {
  /** Set on a cohort's own page (`/live/{slug}/{number}`). */
  ownCohort: number | null;
  details: LiveTrainingDetailsDto;
  layout: LiveLayout;
  recordings: CohortRecordingVM[];
  /** Page README; when set the body sections are rendered from it instead of `details`. */
  readme: string | null;
  /** `https://wa.me/…` link, or null. */
  whatsappHref: string | null;
  /** The number as people read it, e.g. "+971506116685". */
  whatsappLabel: string | null;
};
