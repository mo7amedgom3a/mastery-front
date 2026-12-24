"use client";

import { keepPreviousData, useQueries, useQuery } from "@tanstack/react-query";
import { CalendarPlus, KeyRound, Search } from "lucide-react";
import dynamic from "next/dynamic";
import { usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { TypeFilter } from "@/features/student-dashboard/components/type-filter";
import { safeLmsImage } from "@/features/student-dashboard/model/learning";
import { countByType, productTypePluralLabel } from "@/features/student-dashboard/model/products";
import { useCatalogArtwork } from "@/features/student-dashboard/model/use-artwork";
import { certificateQueries } from "@/lib/api/certificates";
import { commerceQueries, type EntitlementResponse } from "@/lib/api/commerce";
import { lmsQueries, type LmsEnrollment } from "@/lib/api/lms";
import { cn } from "@/lib/cn";

import { ConsultationAccessCard } from "./components/consultation-card";
import { LmsEnrollmentCard } from "./components/lms-enrollment-card";
import { AccessCard } from "./components/order-sections";

// Loaded on first open: extend several programs with one payment.
const BulkExtendDialog = dynamic(() => import("./components/bulk-extend-dialog").then((module) => module.BulkExtendDialog));

/** Two tabs only. Revoked access (withdrawn grant, refund) is not shown anywhere: a withdrawn course disappears
 * from the student's account (QA BUG-018/024). Access support paused (suspended) stays under «الفعّال», where its
 * card says it is paused and how to get it back; there is no separate «الموقوف» tab. */
const FILTERS = [
  { status: "active", label: "الفعّال", statuses: ["active", "suspended"] },
  { status: "expired", label: "المنتهي", statuses: ["expired"] },
] as const;

type Filter = (typeof FILTERS)[number]["status"];

/** One card per product: several orders can grant the same course, so the longest access wins. */
function pickBestEntitlement(current: EntitlementResponse, candidate: EntitlementResponse): EntitlementResponse {
  const expiry = (item: EntitlementResponse) =>
    item.expires_at ? Date.parse(item.expires_at) : Number.POSITIVE_INFINITY;
  if (expiry(candidate) !== expiry(current)) return expiry(candidate) > expiry(current) ? candidate : current;
  const created = (item: EntitlementResponse) => (item.created_at ? Date.parse(item.created_at) : 0);
  return created(candidate) > created(current) ? candidate : current;
}

/** Arabic-aware, case-insensitive name search (the titles are mostly Arabic). */
function normalizeQuery(value: string): string {
  return value.toLocaleLowerCase("ar").replace(/\s+/g, " ").trim();
}

/** The API caps one page at 100; a bundle-heavy library needs several of them. */
const PAGE_SIZE = 100;
const MAX_PAGES = 50;

/** Sized by the content column, not the window: the sidebar takes a share of wide screens. */
const GRID = "m-0 grid list-none gap-5 p-0 @xl:grid-cols-2 @4xl:grid-cols-3";

/**
 * What the student can open, with when access started and when it ends. Filtered by status, and by
 * product type through `?type=` (so a link from the dashboard home lands already filtered).
 */

/** The LMS reports completion as a number (sometimes a string); a whole 0–100 percent, or null. */
function livePercent(value: unknown): number | null {
  const number = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.min(100, Math.max(0, Math.round(number))) : null;
}
export function AccessPage() {
  const [bulkOpen, setBulkOpen] = useState(false);
  // Client-side narrowing of the loaded page: a program (bundle/package), a category, or a name.
  const [query, setQuery] = useState("");
  const [programId, setProgramId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const type = searchParams.get("type") || null;
  const setParam = (name: "type" | "status", next: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next) params.set(name, next);
    else params.delete(name);
    const nextQuery = params.toString();
    // `history.replaceState` updates the query string without a server round trip.
    window.history.replaceState(null, "", nextQuery ? `${pathname}?${nextQuery}` : pathname);
  };
  const setType = (next: string | null) => setParam("type", next);

  // Courses the LMS enrolled the student in with no purchase here (learners from before this site), active
  // or ended. They have no program or category, so only name and type narrow them.
  const lmsEnrollments = useQuery(lmsQueries.enrollments());
  const activeLms = lmsEnrollments.data?.items ?? [];
  const endedLms = lmsEnrollments.data?.ended_items ?? [];

  // With nothing active the page opens on «المنتهي», so a student whose access ran out sees their programs
  // and not an empty page. The tab they choose (`?status=`) always wins.
  const activePages = useQueries({
    queries: FILTERS[0].statuses.map((status) => commerceQueries.entitlements({ status, limit: PAGE_SIZE, offset: 0 })),
  });
  const noActiveAccess = activePages.every((page) => page.isSuccess && page.data.total === 0);
  const nothingActive = noActiveAccess && !lmsEnrollments.isPending && activeLms.length === 0;
  const endedPage = useQuery({
    ...commerceQueries.entitlements({ status: "expired", limit: PAGE_SIZE, offset: 0 }),
    enabled: noActiveAccess,
  });
  const hasEnded = (endedPage.data?.total ?? 0) > 0 || endedLms.length > 0;
  const chosen = FILTERS.find((option) => option.status === searchParams.get("status"))?.status ?? null;
  // An unanswered LMS may still hold active courses: then the empty tab only offers the ended ones.
  const openedOnEnded = chosen === null && nothingActive && hasEnded && !lmsEnrollments.isError;
  const choosing =
    chosen === null &&
    (activePages.some((page) => page.isPending) || (noActiveAccess && (lmsEnrollments.isPending || endedPage.isPending)));
  const filter: Filter = chosen ?? (openedOnEnded ? "expired" : "active");

  const statuses = FILTERS.find((option) => option.status === filter)?.statuses ?? ["active"];
  const firstPages = useQueries({
    queries: statuses.map((status) => ({
      ...commerceQueries.entitlements({ status, limit: PAGE_SIZE, offset: 0 }),
      placeholderData: keepPreviousData,
    })),
  });
  // The first page reports how many rows exist; fetch the rest so a large library (bundle members
  // plus individual courses) is never cut off at 100.
  const restQueries = statuses.flatMap((status, index) => {
    const total = firstPages[index]?.data?.total ?? 0;
    const pageCount = Math.min(Math.ceil(total / PAGE_SIZE), MAX_PAGES);
    return Array.from({ length: Math.max(0, pageCount - 1) }, (_, page) => ({
      ...commerceQueries.entitlements({ status, limit: PAGE_SIZE, offset: (page + 1) * PAGE_SIZE }),
      placeholderData: keepPreviousData,
    }));
  });
  const restPages = useQueries({ queries: restQueries });
  const pages = [...firstPages, ...restPages];
  const access = {
    isPending: firstPages.some((page) => page.isPending),
    isError: pages.some((page) => page.isError),
    isFetching: pages.some((page) => page.isFetching),
    dataUpdatedAt: Math.max(0, ...pages.map((page) => page.dataUpdatedAt)),
  };
  // Several orders can grant the same product (a package plus a later single purchase): one card.
  const byProduct = new Map<string, EntitlementResponse>();
  for (const item of pages.flatMap((page) => page.data?.items ?? [])) {
    const current = byProduct.get(item.product_id);
    byProduct.set(item.product_id, current ? pickBestEntitlement(current, item) : item);
  }
  const items = [...byProduct.values()];
  const artwork = useCatalogArtwork(items.flatMap((item) => (item.product_slug ? [item.product_slug] : [])));
  // The LMS is the only place with a real cover for a course; the catalog art is the fallback.
  const lmsCourses = useQuery(lmsQueries.courses({ page: 1, page_size: 50 }));
  // Live completion per access card, the same LMS numbers the home page (/students) shows. An access that delivers
  // several LMS courses (a diploma) shows their average.
  const lmsByEntitlement = useMemo(() => {
    const map = new Map<string, { image: string | null; instructor: string | null; progress: number | null; parts: number[] }>();
    for (const course of lmsCourses.data?.items ?? []) {
      if (!course.entitlement_id) continue;
      const entry = map.get(course.entitlement_id) ?? {
        image: safeLmsImage(course.image_url),
        instructor: course.trainer?.trim() || null,
        progress: null,
        parts: [],
      };
      const percent = livePercent(course.progress_percent);
      if (percent != null) entry.parts.push(percent);
      entry.progress = entry.parts.length ? Math.round(entry.parts.reduce((sum, value) => sum + value, 0) / entry.parts.length) : null;
      map.set(course.entitlement_id, entry);
    }
    return map;
  }, [lmsCourses.data]);
  // Live LMS completion by course, for cards the synced snapshot doesn't cover yet (new or LMS-only courses).
  const lmsProgressByCourse = useMemo(() => {
    const map = new Map<number, number>();
    for (const course of lmsCourses.data?.items ?? []) {
      const percent = livePercent(course.progress_percent);
      if (percent != null) map.set(course.lms_course_id, percent);
    }
    return map;
  }, [lmsCourses.data]);
  // A program is a bundle/package the customer owns; its contents are the rows that point at it.
  const programs = (() => {
    const byId = new Map<string, { id: string; title: string; type: string; count: number }>();
    for (const item of items) {
      if (item.product_type !== "bundle" && item.product_type !== "package") continue;
      if (!byId.has(item.product_id)) {
        byId.set(item.product_id, {
          id: item.product_id,
          title: item.product_title ?? item.product_slug ?? "برنامج",
          type: item.product_type,
          count: 0,
        });
      }
    }
    for (const program of byId.values()) {
      program.count = items.filter(
        (item) => item.product_id !== program.id && (item.program_ids ?? []).includes(program.id),
      ).length;
    }
    return [...byId.values()].sort((a, b) => a.title.localeCompare(b.title, "ar"));
  })();

  // Categories come from the customer's own resources, not the whole catalog.
  const categories = (() => {
    const byId = new Map<string, { id: string; name: string; count: number }>();
    for (const item of items) {
      if (!item.category_id || !item.category_name) continue;
      const entry = byId.get(item.category_id) ?? { id: item.category_id, name: item.category_name, count: 0 };
      entry.count += 1;
      byId.set(item.category_id, entry);
    }
    return [...byId.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ar"));
  })();

  const needle = normalizeQuery(query);
  const scoped = items.filter((item) => {
      if (programId && item.product_id !== programId && !(item.program_ids ?? []).includes(programId)) return false;
      if (categoryId && item.category_id !== categoryId) return false;
      if (!needle) return true;
      return (
        normalizeQuery(item.product_title ?? "").includes(needle) ||
        normalizeQuery(item.product_slug ?? "").includes(needle)
      );
  });

  // Products whose certificate the learner can issue now: their cards lead to the claim.
  const certificates = useQuery(certificateQueries.mine());
  const certificateReady = useMemo(
    () => new Set((certificates.data?.ready_items ?? []).map((item) => item.product_id.toLowerCase())),
    [certificates.data],
  );
  const lmsTypeOf = (item: LmsEnrollment) => (item.is_diploma ? "diploma" : "course");
  const entitledIds = new Set(items.map((item) => item.entitlement_id));
  const lmsListed = filter === "active" ? activeLms : endedLms;
  const lmsScoped =
    !programId && !categoryId
      ? lmsListed.filter(
          (item) =>
            !(item.entitlement_id && entitledIds.has(item.entitlement_id)) &&
            (!needle || normalizeQuery(item.title ?? "").includes(needle)),
        )
      : [];

  const counts = countByType(
    [...scoped.map((item) => item.product_type ?? ""), ...lmsScoped.map(lmsTypeOf)],
    (value) => value,
  );
  // A type that isn't in this list (e.g. after switching status) filters nothing out of sight.
  const selected = type && counts.some((count) => count.type === type) ? type : null;
  const visible = selected ? scoped.filter((item) => item.product_type === selected) : scoped;
  const visibleLms = selected ? lmsScoped.filter((item) => lmsTypeOf(item) === selected) : lmsScoped;
  const narrowed = Boolean(programId || categoryId || query.trim() || selected);

  // `?extended=N` after paying for N programs at once (1 for a single extension).
  const extendedCount = Number.parseInt(searchParams.get("extended") ?? "", 10);
  const extended = Number.isFinite(extendedCount) && extendedCount > 0;

  return (
    <div className="@container flex flex-col gap-6">
      {bulkOpen ? <BulkExtendDialog onClose={() => setBulkOpen(false)} /> : null}
      {extended ? (
        <div className="ma-alert ma-alert--success" role="status">
          <div>
            <p className="ma-alert__title">تم الدفع بنجاح</p>
            <p className="ma-alert__text">
              {extendedCount > 1
                ? `يُضاف التمديد إلى تاريخ انتهاء ${extendedCount} برامج خلال لحظات بعد تأكيد الدفع.`
                : "يُضاف التمديد إلى تاريخ انتهاء وصولك خلال لحظات بعد تأكيد الدفع."}
            </p>
          </div>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <TypeFilter counts={counts} total={scoped.length + lmsScoped.length} value={selected} onChange={setType} />
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="تصفية حسب الحالة" className="ma-cluster">
            {FILTERS.map((option) => (
              <button
                key={option.status}
                type="button"
                aria-pressed={filter === option.status}
                onClick={() => setParam("status", option.status)}
                className={cn("ma-btn ma-btn--sm min-h-11", filter === option.status ? "ma-btn--secondary" : "ma-btn--soft")}
              >
                {option.label}
              </button>
            ))}
          </div>
          {items.some((item) => item.expires_at) ? (
            <button type="button" onClick={() => setBulkOpen(true)} className="ma-btn ma-btn--sm ma-btn--primary min-h-11 gap-2">
              <CalendarPlus aria-hidden="true" className="size-4 fill-none" />
              تمديد عدة برامج معًا
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 fill-none text-fg-muted"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="ابحث باسم الدورة أو البرنامج"
              placeholder="ابحث باسم الدورة…"
              className="ma-input min-h-11 w-full ps-9"
            />
          </div>
          {programs.length > 0 ? (
            <select
              value={programId}
              onChange={(event) => setProgramId(event.target.value)}
              aria-label="تصفية حسب البرنامج"
              className="ma-input min-h-11 max-w-[280px]"
            >
              <option value="">كل البرامج</option>
              {programs.map((program) => (
                <option key={program.id} value={program.id}>
                  {program.title} ({program.count})
                </option>
              ))}
            </select>
          ) : null}
          {categories.length > 0 ? (
            <select
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              aria-label="تصفية حسب التصنيف"
              className="ma-input min-h-11 max-w-[240px]"
            >
              <option value="">كل التصنيفات</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name} ({category.count})
                </option>
              ))}
            </select>
          ) : null}
        </div>
        {narrowed ? (
          <p className="m-0 text-sm text-fg-muted" role="status">
            عرض {visible.length + visibleLms.length} من {items.length + lmsListed.length}
          </p>
        ) : null}
      </div>

      {openedOnEnded ? (
        <div className="ma-alert ma-alert--warning" role="status">
          <div>
            <p className="ma-alert__title">انتهت مدة وصولك إلى برامجك</p>
            <p className="ma-alert__text">
              تقدّمك فيها محفوظ. مدّد وصولك أو جدّده من بطاقة البرنامج لتكمل من حيث توقفت.
            </p>
          </div>
        </div>
      ) : null}

      {access.isPending || choosing || (items.length === 0 && lmsEnrollments.isPending) ? (
        <div role="status" className={GRID}>
          <span className="sr-only">جارٍ التحميل…</span>
          <Skeleton className="h-96" />
          <Skeleton className="h-96 @max-xl:hidden" />
          <Skeleton className="h-96 @max-4xl:hidden" />
        </div>
      ) : access.isError ? (
        <div className="ma-alert ma-alert--warning" role="alert">
          <div>
            <p className="ma-alert__title">تعذّر تحميل وصولك</p>
            <p className="ma-alert__text">تحقّق من اتصالك ثم حدّث الصفحة.</p>
          </div>
        </div>
      ) : visible.length === 0 && visibleLms.length === 0 ? (
        <div className="flex flex-col items-start gap-4 rounded-panel border border-line p-6 md:p-10">
          <KeyRound aria-hidden="true" className="size-8 fill-none text-accent" />
          <p className="m-0 text-fg-muted">
            {narrowed
              ? "لا توجد نتائج مطابقة لهذه التصفية."
              : filter === "active"
                ? "لا يوجد لديك وصول فعّال حالياً."
                : "لا يوجد وصول منتهٍ."}
          </p>
          {narrowed ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setProgramId("");
                setCategoryId("");
                setType(null);
              }}
              className="ma-btn ma-btn--soft min-h-11"
            >
              إزالة التصفية
            </button>
          ) : filter === "active" && hasEnded ? (
            <button type="button" onClick={() => setParam("status", "expired")} className="ma-btn ma-btn--primary min-h-11">
              عرض برامجي المنتهية
            </button>
          ) : filter === "active" ? (
            <ButtonLink href={routes.search} variant="primary">
              تصفّح البرامج
            </ButtonLink>
          ) : null}
        </div>
      ) : (
        <ul
          aria-label={selected ? productTypePluralLabel(selected) : "كل البرامج"}
          aria-busy={access.isFetching}
          className={GRID}
        >
          {visibleLms.map((enrollment, index) => (
            <li key={`lms:${enrollment.lms_course_id}`} className="min-w-0">
              <LmsEnrollmentCard enrollment={enrollment} index={index} ended={filter === "expired"} progress={lmsProgressByCourse.get(enrollment.lms_course_id) ?? null} />
            </li>
          ))}
          {visible.map((entitlement, index) => {
            const known = entitlement.product_slug ? artwork.get(entitlement.product_slug) : undefined;
            const lms = lmsByEntitlement.get(entitlement.entitlement_id);
            return (
              <li key={entitlement.entitlement_id} className="min-w-0">
                {entitlement.product_type === "consultation" ? (
                  <ConsultationAccessCard
                    entitlement={entitlement}
                    title={known?.title}
                    image={lms?.image ?? known?.image}
                    instructor={known?.instructor ?? lms?.instructor}
                    duration={known?.duration}
                    index={index}
                  />
                ) : (
                  <AccessCard
                    entitlement={entitlement}
                    now={access.dataUpdatedAt}
                    title={known?.title}
                    image={lms?.image ?? known?.image}
                    instructor={known?.instructor ?? lms?.instructor}
                    index={index}
                    liveProgress={lms?.progress ?? null}
                    certificateReady={certificateReady.has(entitlement.product_id.toLowerCase())}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
