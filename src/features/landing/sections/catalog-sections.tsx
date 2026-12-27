"use client";

import { CalendarClock, Clock, Layers, UserRound } from "lucide-react";
import type { Route } from "next";
import { useState } from "react";

import { actionsFor } from "@/components/shop/card-actions-for";
import { AppLink } from "@/components/ui/app-link";
import { FilterChips } from "@/components/ui/filter-chips";
import type { ProductCardMeta } from "@/components/ui/product-card";
import { routes } from "@/config/routes";
import { compositionLabel } from "@/features/bundle-detail/model/mappers";
import type { BundleCardVM } from "@/features/bundle-detail/model/types";
import { formatCount, formatNumber } from "@/lib/format";

import { BundleCover } from "../components/bundle-cover";
import { ProductRailSection } from "../components/product-rail-section";
import { usePersonalRow } from "../components/personal-landing";
import { MAX_CARDS } from "../model/limits";
import { mergeCourses, personalOrder } from "../model/order";
import type {
  ConsultationCardVM,
  CourseCardVM,
  FilterVM,
  LandingRowName,
  PackageCardVM,
  PersonalLanding,
} from "../model/types";

const COURSE_FORMS = { one: "دورة واحدة", two: "دورتان", few: "دورات", many: "دورة" };
const SESSION_FORMS = { one: "جلسة واحدة", two: "جلستان", few: "جلسات", many: "جلسة" };

/** "View all" under a rail: the search for the selected chip when it has one, else the whole listing. */
function viewAllFor(filter: FilterVM | null, kind: string, all: { label: string; href: Route }) {
  return filter?.href ? { label: `كل ${kind} ${filter.label}`, href: filter.href } : all;
}

/**
 * A row's cards and chips: in the visitor's own order once it is known, else the page's default one,
 * and under the selected chip (null = all).
 */
function useRow<T extends { filterKeys: string[] }>(
  name: LandingRowName,
  defaultItems: T[],
  defaultFilters: FilterVM[],
  slugOf: (item: T) => string,
  /** The visitor's items the page doesn't carry, added to its own. */
  withPersonal?: (items: T[], landing: PersonalLanding) => T[],
) {
  const [active, setActive] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const landing = usePersonalRow(name, name, touched);
  const order = landing?.rows[name];
  const personal =
    landing && order
      ? personalOrder(withPersonal?.(defaultItems, landing) ?? defaultItems, defaultFilters, slugOf, order)
      : null;
  const { items, filters } = personal ?? { items: defaultItems, filters: defaultFilters };

  // Only offer filters that can actually show a card. Otherwise a zero-match filter would hide the
  // whole rail (chips included) and leave the visitor unable to switch back.
  const available = filters.filter((item) => items.some((entry) => entry.filterKeys.includes(item.key)));
  const filter = available.find((item) => item.key === active) ?? null;
  const visible = (filter ? items.filter((item) => item.filterKeys.includes(filter.key)) : items).slice(
    0,
    MAX_CARDS,
  );
  const select = (key: string | null) => {
    setTouched(true);
    setActive(key);
  };
  return {
    filter,
    visible,
    filters: available,
    select,
    personal: personal !== null,
    // A new order or chip starts the carousel at its first card.
    railKey: `${personal ? "personal" : "default"}:${filter?.key ?? "all"}`,
    /** Click analytics: tells the personal order's clicks from the default one's. */
    surface: `landing-${name}${personal ? "-personal" : ""}`,
  };
}

function courseMeta(course: CourseCardVM): ProductCardMeta[] {
  const meta: ProductCardMeta[] = [];
  if (course.instructor) meta.push({ icon: UserRound, label: course.instructor, avatar: course.instructorAvatar });
  if (course.duration) meta.push({ icon: Clock, label: course.duration });
  return meta;
}

export function CoursesSection({
  courses,
  total,
  filters,
}: {
  courses: CourseCardVM[];
  total: number;
  filters: FilterVM[];
}) {
  const { filter, visible, filters: availableFilters, select, personal, railKey, surface } = useRow("courses", courses, filters, (course) => course.slug, (items, landing) =>
    mergeCourses(items, landing.courses, filters),
  );
  return (
    <ProductRailSection
      id="courses"
      label="الدورات"
      title={personal ? "دورات مقترحة لك" : "دورات مختارة من خبراء ماستري"}
      lead={
        total > 0
          ? `أكثر من ${formatNumber(total)} دورة مسجّلة في التسويق والإدارة والمبيعات والمالية وغيرها — ابدأ بما يناسب هدفك.`
          : undefined
      }
      viewAll={viewAllFor(filter, "دورات", { label: "كل الدورات", href: routes.courses })}
      railKey={railKey}
      cards={visible.map((course, position) => ({
        key: course.id,
        href: course.href,
        title: course.title,
        image: course.image,
        color: "coral",
        tag: course.category,
        summary: course.summary ?? "دورة مسجّلة يقدّمها خبراء ماستري، تتعلّمها بإيقاعك ومن أي جهاز.",
        meta: courseMeta(course),
        price: course.price,
        actions: actionsFor("course", course),
        tracking: { surface, position },
      }))}
    >
      <FilterChips
        label="تصفية الدورات حسب المجال"
        filters={availableFilters}
        activeKey={filter?.key ?? null}
        onSelect={select}
      />
    </ProductRailSection>
  );
}

export function DiplomasSection({ diplomas, filters }: { diplomas: CourseCardVM[]; filters: FilterVM[] }) {
  const { filter, visible, filters: availableFilters, select, personal, railKey, surface } = useRow("diplomas", diplomas, filters, (diploma) => diploma.slug);
  return (
    <ProductRailSection
      id="diplomas"
      label="الدبلومات"
      title={personal ? "دبلومات مقترحة لك" : "دبلومات احترافية بدفعات مباشرة"}
      lead="برامج متكاملة متعددة الوحدات تُقدَّم على دفعات مع الخبراء — احجز مقعدك في الدفعة القادمة."
      tone="alt"
      viewAll={viewAllFor(filter, "دبلومات", { label: "كل الدبلومات", href: routes.diplomas })}
      railKey={railKey}
      cards={visible.map((diploma, position) => ({
        key: diploma.href,
        href: diploma.href,
        title: diploma.title,
        image: diploma.image,
        color: diploma.live ? "sky" : "yellow",
        tag: diploma.live ? "دبلوم مباشر" : "دبلوم",
        summary: diploma.summary ?? "برنامج متكامل متعدد الوحدات يُقدَّم على دفعات مع خبراء ماستري.",
        meta: courseMeta(diploma),
        price: diploma.price,
        // A live diploma is booked per batch, on its page.
        ...(diploma.live ? { ctaLabel: "تفاصيل الدبلوم" } : { actions: actionsFor("diploma", diploma) }),
        tracking: { surface, position },
      }))}
    >
      <FilterChips
        label="تصفية الدبلومات حسب المجال"
        filters={availableFilters}
        activeKey={filter?.key ?? null}
        onSelect={select}
      />
    </ProductRailSection>
  );
}

export function PackagesSection({ packages, filters }: { packages: PackageCardVM[]; filters: FilterVM[] }) {
  const { filter, visible, filters: availableFilters, select, personal, railKey, surface } = useRow("packages", packages, filters, (pkg) => `package-${pkg.id}`);
  return (
    <ProductRailSection
      id="packages"
      label="الباقات"
      title={personal ? "باقات مقترحة لك" : "باقات تجمع عدة دورات حول هدف واحد"}
      lead="مسارات جاهزة في التسويق والمالية والمبيعات والتميز الوظيفي، تحصل فيها على عدد من الدورات معاً."
      viewAll={viewAllFor(filter, "باقات", { label: "كل الباقات", href: routes.packages })}
      railKey={railKey}
      cards={visible.map((pkg, position) => {
        const courses = pkg.courseCount > 0 ? formatCount(pkg.courseCount, COURSE_FORMS) : null;
        return {
          key: pkg.id,
          href: pkg.href,
          title: pkg.title,
          image: pkg.image,
          color: "green",
          tag: "باقة",
          summary: pkg.summary ?? (courses ? `مسار يضم ${courses} مختارة حول هدف مهني واحد.` : null),
          meta: courses ? [{ icon: Layers, label: courses }] : [],
          price: pkg.price,
          actions: actionsFor("package", pkg),
          tracking: { surface, position },
        };
      })}
    >
      <FilterChips
        label="تصفية الباقات حسب المجال"
        filters={availableFilters}
        activeKey={filter?.key ?? null}
        onSelect={select}
      />
    </ProductRailSection>
  );
}

export function BundlesSection({ bundles, filters }: { bundles: BundleCardVM[]; filters: FilterVM[] }) {
  const { filter, visible, filters: availableFilters, select, personal, railKey, surface } = useRow("bundles", bundles, filters, (bundle) => bundle.id);
  return (
    <ProductRailSection
      id="bundles"
      label="حزم ماستري"
      title={personal ? "حزم مقترحة لك" : "حزم تجمع الدبلومات والدورات والاستشارات في مسار واحد"}
      lead="مسارات متكاملة صمّمها خبراء ماستري حول هدف مهني واضح: دبلوم ودورات مختارة مع استشارة فردية، باشتراك واحد وسعر أقل."
      railKey={railKey}
      cards={visible.map((bundle, position) => {
        const composition = compositionLabel(bundle.composition);
        return {
          key: bundle.id,
          href: bundle.href,
          title: bundle.title,
          image: bundle.image,
          // Drawn from the bundle's contents; uploaded covers varied too much to read as one family.
          cover: <BundleCover bundle={bundle} tone={bundles.indexOf(bundle)} />,
          color: "sky",
          tag: "حزمة",
          summary: bundle.summary,
          meta: composition ? [{ icon: Layers, label: composition }] : [],
          price: bundle.price,
          tracking: { surface, position },
        };
      })}
    >
      <FilterChips
        label="تصفية الحزم حسب المجال"
        filters={availableFilters}
        activeKey={filter?.key ?? null}
        onSelect={select}
      />
    </ProductRailSection>
  );
}

export function ConsultationsSection({
  consultations,
  filters,
}: {
  consultations: ConsultationCardVM[];
  filters: FilterVM[];
}) {
  const { filter, visible, filters: availableFilters, select, personal, railKey, surface } = useRow("consultations", consultations, filters, (item) => item.slug ?? `consultation-${item.id}`);
  return (
    <ProductRailSection
      id="consultations"
      label="الاستشارات"
      title={personal ? "استشارات مقترحة لك" : "استشارات فردية مع الخبراء"}
      tone="alt"
      lead="احجز جلسة مع خبير في مجالك واحصل على إجابات مخصّصة لمشروعك أو مسيرتك المهنية."
      viewAll={viewAllFor(filter, "استشارات", { label: "كل الاستشارات", href: routes.consultations })}
      railKey={railKey}
      cards={visible.map((consultation, position) => {
        const meta: ProductCardMeta[] = [];
        if (consultation.consultant) meta.push({ icon: UserRound, label: consultation.consultant });
        if (consultation.sessions > 0) {
          const sessions = formatCount(consultation.sessions, SESSION_FORMS);
          meta.push({
            icon: CalendarClock,
            label: consultation.sessionLength ? `${sessions} · ${consultation.sessionLength}` : sessions,
          });
        }
        return {
          key: consultation.slug ?? consultation.id,
          href: consultation.href,
          title: consultation.title,
          image: consultation.image,
          // Consultant artwork puts the expert's name at the bottom edge: full width, uncropped.
          media: "natural" as const,
          color: "lilac",
          tag: "استشارة",
          summary:
            consultation.summary ??
            (consultation.consultant ? `جلسة فردية عبر اجتماع مرئي مع ${consultation.consultant}.` : null),
          meta,
          price: consultation.price,
          actions: <ConsultationActions consultation={consultation} />,
          tracking: { surface, position },
        };
      })}
    >
      <FilterChips
        label="تصفية الاستشارات حسب المجال"
        filters={availableFilters}
        activeKey={filter?.key ?? null}
        onSelect={select}
      />
    </ProductRailSection>
  );
}

/**
 * Wishlist heart plus "احجز الآن", which opens the consultation page with the booking dialog open.
 * Above the card's stretched title link (`relative z-10`) so it is its own click target.
 */
function ConsultationActions({ consultation }: { consultation: ConsultationCardVM }) {
  return (
    <div className="relative z-10 flex items-center gap-2">
      {/* Saved by legacy numeric id; B2C-only consultations have no wishlist key. */}
      {consultation.id > 0 ? actionsFor("consultation", consultation) : null}
      <AppLink
        href={routes.consultationBooking(consultation.slug ?? consultation.id)}
        aria-label={`احجز الآن: «${consultation.title}»`}
        className="ma-btn ma-btn--sm ma-btn--primary min-h-11 px-3 text-sm"
      >
        احجز الآن
      </AppLink>
    </div>
  );
}
