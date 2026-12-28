"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { UserRoundPen } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DashboardActionLink } from "@/features/student-dashboard/components/dashboard-action-link";
import { routes } from "@/config/routes";
import { isOnboardingSkipped } from "@/features/onboarding/model/skip";
import { certificateQueries } from "@/lib/api/certificates";
import { commerceQueries } from "@/lib/api/commerce";
import { customerQueries } from "@/lib/api/customers";
import { lmsQueries } from "@/lib/api/lms";
import { useAuthStore } from "@/lib/auth/store";
import { insightsQueries } from "@/lib/api/insights";
import { liveSeatQueries } from "@/lib/api/live-seats";
import { formatCount } from "@/lib/format";

import { LiveSeatCard } from "@/features/live-seats/live-seat-card";
import { LearningPathPanel } from "@/features/student-learning-path/components/learning-path-panel";

import { ExamsPanel } from "./components/exams-panel";
import { InviteFriendCard } from "./components/invite-friend-card";
import { LearningListPanel } from "./components/learning-list-panel";
import { LearningProgressPanel } from "./components/learning-progress-panel";
import { LearningStatsPanel } from "./components/learning-stats-panel";
import { NextConsultationPanel } from "./components/next-consultation-panel";
import { NotificationsPanel } from "./components/notifications-panel";
import { ResumeLearningHero } from "./components/resume-learning-hero";
import { averageProgress, learningPrograms, splitEnded } from "./model/learning";
import { useCatalogArtwork } from "./model/use-artwork";

// Charts (recharts), the labs catalog and the animated loader (motion) are the heaviest parts of the
// dashboard: they load as their own chunks after the learning hero and list, so slower machines show
// the courses first instead of parsing all of it before anything appears.
const InsightsSnapshotPanel = dynamic(
  () => import("./components/insights-snapshot-panel").then((module) => module.InsightsSnapshotPanel),
  { loading: () => <Skeleton className="h-52 rounded-panel" /> },
);
const LabsSkillPanel = dynamic(
  () => import("@/features/labs/components/labs-dashboard").then((module) => module.LabsSkillPanel),
  { loading: () => <Skeleton className="h-72 flex-1 rounded-panel" /> },
);
const LabsDashboardSection = dynamic(
  () => import("@/features/labs/components/labs-dashboard").then((module) => module.LabsDashboardSection),
  { loading: () => <Skeleton className="h-72 rounded-panel" /> },
);
const RecommendationGrid = dynamic(
  () => import("./components/recommendation-grid").then((module) => module.RecommendationGrid),
  { loading: () => <Skeleton className="h-64 rounded-panel" /> },
);

const DASHBOARD_COURSES = { page: 1, page_size: 50 } as const;

/**
 * Starts the dashboard's reads together with the onboarding check instead of after it, so the
 * slowest one (the LMS courses) is already on its way while the profile is read.
 */
function usePrefetchDashboard() {
  const queryClient = useQueryClient();
  useEffect(() => {
    void queryClient.prefetchQuery(lmsQueries.courses(DASHBOARD_COURSES));
    void queryClient.prefetchQuery(lmsQueries.quizzes());
    void queryClient.prefetchQuery(lmsQueries.summary());
    void queryClient.prefetchQuery(commerceQueries.ownedProducts({ status: "active", limit: 100 }));
    void queryClient.prefetchQuery(liveSeatQueries.waiting());
    void queryClient.prefetchQuery(certificateQueries.mine());
    void queryClient.prefetchQuery(insightsQueries.overview("30d"));
  }, [queryClient]);
}

const noSubscription = () => () => undefined;

const LEARNING_FORMS = {
  one: "برنامج واحد",
  two: "برنامجان",
  few: "برامج",
  many: "برنامجاً",
};

/**
 * Sends a customer who neither finished nor skipped onboarding to it. Undecided (still loading, or
 * leaving) renders nothing, so the dashboard never flashes before the redirect.
 */
function useOnboardingGate(): { ready: boolean; completed: boolean } {
  const router = useRouter();
  const customerId = useAuthStore((state) => state.user?.customer_id ?? null);
  const profile = useQuery(customerQueries.learningProfile());
  const completed = Boolean(profile.data?.onboarding_completed_at);
  // localStorage is only readable in the browser: null while rendering on the server.
  const skipped = useSyncExternalStore(
    noSubscription,
    () => (customerId ? isOnboardingSkipped(customerId) : null),
    () => null,
  );

  // An outdated "not completed" is no reason to leave: wait for the read that is replacing it.
  const mustOnboard = profile.isSuccess && !profile.isFetching && !completed && skipped === false;
  useEffect(() => {
    if (mustOnboard) router.replace(routes.studentOnboarding());
  }, [mustOnboard, router]);

  // A failed profile read shouldn't lock the customer out of their dashboard.
  const decided = profile.isError || (profile.isSuccess && (completed || skipped === true));
  return { ready: decided, completed };
}

/** Shown until onboarding is done (e.g. after "skip"): the way back into it. */
function CompleteProfileCard() {
  return (
    <aside
      aria-labelledby="complete-profile-title"
      className="flex flex-wrap items-center justify-between gap-5 rounded-panel border border-line-strong bg-surface-alt p-5 md:p-6"
    >
      <div className="flex min-w-0 items-start gap-4">
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-ink">
          <UserRoundPen className="size-6 fill-none" />
        </span>
        <div className="flex flex-col gap-1">
          <h2 id="complete-profile-title" className="m-0 text-lg font-bold">
            ابنِ ملفك التعليمي
          </h2>
          <p className="m-0 max-w-[55ch] leading-7 text-fg-muted">
            أخبرنا بأهدافك والمهارات التي تريد اكتسابها في دقيقتين، لنقترح عليك ما يناسبك.
          </p>
        </div>
      </div>
      <ButtonLink href={routes.studentOnboarding()} variant="primary">
        أكمل ملفك
      </ButtonLink>
    </aside>
  );
}

function DashboardOverview({ onboardingCompleted }: { onboardingCompleted: boolean }) {
  const user = useAuthStore((state) => state.user);
  // All of them (the API caps at 100), so the snapshot fallback covers every owned program.
  const owned = useQuery(commerceQueries.ownedProducts({ status: "active", limit: 100 }));
  const lmsCourses = useQuery(lmsQueries.courses(DASHBOARD_COURSES));
  const certificates = useQuery(certificateQueries.mine());

  const allProducts = owned.data?.items ?? [];
  const lmsItems = lmsCourses.data?.items ?? [];
  const artwork = useCatalogArtwork(allProducts.map((product) => product.slug));
  const programsResult = learningPrograms(lmsItems, allProducts, artwork);
  // A live diploma whose course is not in the LMS yet has its own card: there is nothing to continue in it.
  const liveSeats = useQuery(liveSeatQueries.waiting()).data ?? [];
  const waitingIds = new Set(liveSeats.map((seat) => seat.entitlement_id));
  const programs = programsResult.items
    .filter((program) => !program.entitlementId || !waitingIds.has(program.entitlementId))
    .toSorted((a, b) => (b.lastActivity ?? "").localeCompare(a.lastActivity ?? ""));
  const { current, ended } = splitEnded(programs);
  const average = averageProgress(current);

  // The saved /me/products snapshot (real progress from the learner sync) shows as soon as it arrives;
  // the live LMS list replaces it when it comes, and stays the fallback when that call fails. Only a
  // student with no snapshot (LMS-only enrollments) waits for the LMS. No mock data is involved.
  const snapshotReady = owned.isSuccess && allProducts.length > 0;
  const learningPending = lmsCourses.isPending
    ? !snapshotReady
    : (owned.isPending && lmsItems.length === 0) || (lmsCourses.isError && owned.isPending);
  const learningError = lmsCourses.isError && owned.isError;
  // Only what the student can open: ended programs live in «تعلّمي» ← «المنتهي», so nobody takes them for theirs.
  const resume = learningPending ? null : (current[0] ?? null);

  const validCertificates = certificates.data
    ? certificates.data.items.filter((certificate) => certificate.status !== "revoked")
    : null;
  // LMS-issued certificates count too.
  const certificateCount = validCertificates
    ? validCertificates.length + (certificates.data?.lms_items?.length ?? 0)
    : null;
  const cpdHours = validCertificates
    ? validCertificates.reduce((sum, certificate) => sum + (certificate.cpd ? (certificate.cpd_hours ?? 0) : 0), 0)
    : null;

  const firstName = user?.full_name?.trim();
  const displayName = firstName && !firstName.includes("@") ? firstName.split(/\s+/)[0] : null;
  const hasLearning = current.length > 0;
  const ownsNothing = owned.isSuccess && !lmsCourses.isPending && allProducts.length === 0 && !hasLearning && ended.length === 0;
  const subtitle = learningPending
    ? "تابع من حيث توقفت، أو اكتشف شيئاً جديداً."
    : current.length > 0
      ? `لديك ${formatCount(current.length, LEARNING_FORMS)} قيد التعلّم، وكل جديد بانتظارك.`
      : liveSeats.length > 0
        ? "مقعدك محجوز، ومواعيد الدبلوم هنا."
        : ended.length > 0
          ? "انتهت مدة وصولك إلى برامجك السابقة، وتقدّمك فيها محفوظ."
          : "ابدأ أول برنامج، وستجد تقدّمك هنا.";

  return (
    <div className="@container flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="m-0 text-2xl leading-[1.4] font-bold md:text-3xl">
          {displayName ? (
            <>
              أهلاً بعودتك، <bdi>{displayName}</bdi>
            </>
          ) : (
            "أهلاً بعودتك"
          )}
        </h1>
        <p className="m-0 max-w-[70ch] leading-7 text-fg-muted">{subtitle}</p>
      </header>

      {onboardingCompleted ? null : <CompleteProfileCard />}

      {liveSeats.map((seat) => (
        <LiveSeatCard key={seat.cohort_id} seat={seat} />
      ))}

      <div className="grid grid-cols-1 gap-6 @4xl:grid-cols-[minmax(0,1fr)_minmax(280px,380px)]">
        {learningPending ? (
          <Skeleton className="h-80 rounded-panel" />
        ) : (
          <ResumeLearningHero program={resume} hasEnded={ended.length > 0} />
        )}

        <LearningStatsPanel
          activePrograms={current.length}
          averageProgress={learningPending ? null : average}
          certificateCount={certificateCount}
          cpdHours={cpdHours}
          loading={learningPending || certificates.isPending}
        />

        <div className="flex min-w-0 flex-col gap-6">
          <LearningListPanel
            programs={current}
            source={programsResult.source}
            pending={learningPending}
            error={learningError}
            onRetry={() => {
              void lmsCourses.refetch();
              void owned.refetch();
            }}
          />
          <LabsSkillPanel className="flex-1" />
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <LearningPathPanel />
          <InsightsSnapshotPanel />
          <NextConsultationPanel />
          <NotificationsPanel />
          <InviteFriendCard />
        </div>

        {/* Below the fold: skipped by layout and paint until scrolled near (cheaper on slow machines). */}
        <div className="grid grid-cols-1 gap-6 [contain-intrinsic-block-size:auto_420px] [content-visibility:auto] @2xl:grid-cols-2 @4xl:col-span-2">
          <ExamsPanel />
          <LearningProgressPanel />
        </div>

        <div className="[contain-intrinsic-block-size:auto_480px] [content-visibility:auto] @4xl:col-span-2">
          <LabsDashboardSection />
        </div>

        <section
          aria-labelledby="what-next-title"
          className="flex flex-col gap-4 [contain-intrinsic-block-size:auto_420px] [content-visibility:auto] @4xl:col-span-2"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="flex flex-col gap-1">
              <h2 id="what-next-title" className="m-0 text-xl leading-8 font-bold">
                {ownsNothing ? "ابدأ رحلتك من هنا" : "ماذا تتعلّم بعد؟"}
              </h2>
              <p className="m-0 text-sm text-fg-muted">مقترحة لك بناءً على أهدافك ونشاطك.</p>
            </div>
            <DashboardActionLink href={routes.search} label="تصفّح البرامج" />
          </div>
          {/* One row of 4; «تصفّح البرامج» above leads to the rest (BUG-054). */}
          <RecommendationGrid limit={4} compactLoader={!ownsNothing} />
        </section>
      </div>
    </div>
  );
}

export function DashboardHome() {
  usePrefetchDashboard();
  const gate = useOnboardingGate();

  if (!gate.ready) {
    return (
      <div role="status" className="flex flex-col gap-8">
        <span className="sr-only">جارٍ تحميل لوحتك…</span>
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-28" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  return <DashboardOverview onboardingCompleted={gate.completed} />;
}
