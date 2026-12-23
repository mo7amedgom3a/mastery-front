import type { Route } from "next";

import type { BundleCardVM } from "@/features/bundle-detail/model/types";
import type { LiveTrainingVM } from "@/features/live-training/model/types";
import type { Pricing } from "@/lib/pricing";

/** View models: what sections render. Mapped from API DTOs in `mappers.ts`, never used raw. */

/** One chip in a section's filter row. Items match it through their `filterKeys`. */
export type FilterVM = {
  key: string;
  label: string;
  /** Where "view all" points while this filter is on (e.g. the category listing). */
  href?: Route;
};

export type CourseCardVM = {
  id: number;
  /** Catalog slug (`course-12`, a live diploma's own slug): what the recommendation order names. */
  slug: string;
  title: string;
  summary: string | null;
  image: string | null;
  href: Route;
  category: string | null;
  duration: string | null;
  /** Lead instructor ("… وآخرون" when several); null when unknown. */
  instructor: string | null;
  /** The lead instructor's profile photo, when the experts list has one. */
  instructorAvatar: string | null;
  price: Pricing;
  /** Raw numeric price the learner pays now, for the cart and structured data. Null when unknown or free. */
  priceAmount: number | null;
  /** Filter chips this card appears under. */
  filterKeys: string[];
  /** A live diploma listed with the diplomas: it is booked on its own page, per batch. */
  live?: boolean;
};

export type PackageCardVM = {
  id: number;
  title: string;
  summary: string | null;
  image: string | null;
  href: Route;
  courseCount: number;
  price: Pricing;
  priceAmount: number | null;
  filterKeys: string[];
};

export type ConsultationCardVM = {
  /** Legacy numeric id where one exists; 0 for a B2C product addressed only by slug. */
  id: number;
  /** Catalog slug for B2C products (`expert-consultation-…`); null for legacy consultations. */
  slug: string | null;
  title: string;
  summary: string | null;
  image: string | null;
  href: Route;
  consultant: string | null;
  sessions: number;
  sessionLength: string | null;
  price: Pricing;
  priceAmount: number | null;
  /** Filter chips this card appears under. */
  filterKeys: string[];
};

export type CategoryVM = {
  id: number;
  name: string;
  href: Route;
};

export type StatVM = {
  key: string;
  value: number;
  label: string;
};

export type FaqVM = {
  question: string;
  answer: string;
};

/** The rows of the landing page whose cards are ordered by recommendation. */
export type LandingRowName = "courses" | "diplomas" | "consultations" | "packages" | "bundles";

/** A row's order: every product of the row by catalog slug, best first. */
export type LandingRowOrder = {
  slugs: string[];
  /** How many of the first slugs are the founders' products (default order). */
  leadCount: number;
  /** How many of the first slugs were picked for this visitor; 0 keeps the default order. */
  personalCount: number;
};

/** What the browser gets back for its visitor (`/api/landing/personal`). */
export type PersonalLanding = {
  rows: Partial<Record<LandingRowName, LandingRowOrder>>;
  /** The first courses of the personal order: the page itself only carries a few per category. */
  courses: CourseCardVM[];
};

export type LandingData = {
  categories: CategoryVM[];
  /** The first six are the "all" rail; then what the category chips show. One entry per course. */
  courses: CourseCardVM[];
  courseFilters: FilterVM[];
  coursesTotal: number;
  diplomas: CourseCardVM[];
  diplomaFilters: FilterVM[];
  packages: PackageCardVM[];
  packageFilters: FilterVM[];
  /** حزم ماستري: catalog bundles of diplomas, courses, consultations… */
  bundles: BundleCardVM[];
  bundleFilters: FilterVM[];
  consultations: ConsultationCardVM[];
  consultationFilters: FilterVM[];
  faqs: FaqVM[];
  stats: StatVM[];
  /** Spotlight banner: the featured live trainings, rotated client-side. Empty when none is open. */
  liveTrainings: LiveTrainingVM[];
};
