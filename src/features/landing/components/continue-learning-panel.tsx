"use client";

import { useQuery } from "@tanstack/react-query";
import { PlayCircle } from "lucide-react";

import { QueryProvider } from "@/components/providers/query-provider";
import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { ContinueLearningButton } from "@/features/student-dashboard/components/continue-learning-button";
import { learningPrograms } from "@/features/student-dashboard/model/learning";
import { commerceQueries } from "@/lib/api/commerce";
import { lmsQueries } from "@/lib/api/lms";

const NO_ARTWORK = new Map();

/** The signed-in part of `ContinueLearningCta`, loaded only once someone is signed in. React Query
    comes with it: the homepage is static and ships none of it to visitors. */
export default function ContinueLearningPanel({ firstName }: { firstName: string | null }) {
  return (
    <QueryProvider>
      <SignedInCta firstName={firstName} />
    </QueryProvider>
  );
}

function SignedInCta({ firstName }: { firstName: string | null }) {
  const lms = useQuery(lmsQueries.courses({ page: 1, page_size: 50 }));
  const owned = useQuery(commerceQueries.ownedProducts({ status: "active", limit: 100 }));
  const pending = lms.isPending || (owned.isPending && !lms.data?.items.length);

  const program = pending
    ? null
    : (learningPrograms(lms.data?.items ?? [], owned.data?.items ?? [], NO_ARTWORK)
        .items.filter((item) => item.status !== "expired")
        .toSorted((a, b) => (b.lastActivity ?? "").localeCompare(a.lastActivity ?? ""))[0] ?? null);
  const launchable = Boolean(program && (program.entitlementId || program.lmsCourseId) && !program.detailsHref);
  const greeting = firstName ? `أهلاً ${firstName}` : "أهلاً بعودتك";

  return (
    <section
      aria-labelledby="continue-learning-title"
      className="mt-10 flex w-full flex-col gap-3 rounded-panel border border-line bg-surface p-4 short:mt-6 sm:flex-row sm:items-center sm:gap-4"
    >
      <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-coral/15 text-coral max-sm:hidden">
        <PlayCircle className="size-6 fill-none" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 id="continue-learning-title" className="m-0 text-base font-bold">
          {greeting}، {program ? "تابع من حيث توقفت" : "رحلتك التعليمية بانتظارك"}
        </h2>
        {program ? (
          <p className="m-0 truncate text-sm text-fg-muted">
            <bdi>{program.title}</bdi>
            {" · "}
            <bdi dir="ltr" className="tabular-nums">{program.progress}%</bdi>
          </p>
        ) : pending ? (
          <p className="m-0 text-sm text-fg-muted">جارٍ تحميل برامجك…</p>
        ) : (
          <p className="m-0 text-sm text-fg-muted">ابدأ أول برنامج من لوحتك.</p>
        )}
      </div>
      {program && launchable ? (
        <ContinueLearningButton
          entitlementId={program.entitlementId}
          lmsCourseId={program.lmsCourseId}
          title={program.title}
          block={false}
          label={program.status === "completed" ? "راجع المحتوى" : "تابع التعلّم"}
        />
      ) : (
        <ButtonLink href={program?.detailsHref ?? routes.studentHome} variant="primary">
          {program ? "تابع التعلّم" : "لوحتي"}
        </ButtonLink>
      )}
    </section>
  );
}
