"use client";

import { BookOpen, ChevronDown, GraduationCap, MessagesSquare, Package, type LucideIcon } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { brandBg, brandColorAt } from "@/components/ui/brand-colors";
import { Button, ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DashboardActionLink } from "@/features/student-dashboard/components/dashboard-action-link";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";

import type { LearningProgram } from "../model/learning";
import { startsWithLatin } from "../model/products";
import { ContinueLearningButton } from "./continue-learning-button";
import { DashboardPanel } from "./dashboard-panel";
import { LearningProgress } from "./learning-progress";

/** Rows shown before "show more": the panel sits beside the side column and shouldn't outgrow it. */
const VISIBLE_ROWS = 3;

const TYPE_ICONS: Record<string, LucideIcon> = {
  course: BookOpen,
  diploma: GraduationCap,
  package: Package,
  consultation: MessagesSquare,
};

type LearningListPanelProps = {
  /** Programs the student can open now. */
  programs: readonly LearningProgram[];
  /** Programs whose access is over: listed apart, never as «قيد التعلّم». */
  ended?: readonly LearningProgram[];
  source?: "lms" | "snapshot";
  pending?: boolean;
  error?: boolean;
  onRetry?: () => void;
};

/** The demo's compact «قيد التعلّم» rows, fed by live LMS courses. */
export function LearningListPanel({ programs, ended = [], source = "lms", pending, error, onRetry }: LearningListPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const hidden = Math.max(0, programs.length - VISIBLE_ROWS);
  const shown = expanded ? programs : programs.slice(0, VISIBLE_ROWS);
  const endedSection = !pending && !error && ended.length > 0 ? <EndedPrograms programs={ended} /> : null;
  return (
    <DashboardPanel
      id="learning-list-title"
      title="قيد التعلّم"
      subtitle={source === "snapshot" ? "آخر تقدّم محفوظ من حسابك" : "مرتّبة حسب آخر نشاط"}
      action={
        <DashboardActionLink href={routes.studentAccess}>كل البرامج</DashboardActionLink>
      }
    >
      {pending ? (
        <div role="status" className="flex flex-col gap-3">
          <span className="sr-only">جارٍ تحميل برامجك…</span>
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} className="h-16" />
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-start gap-3">
          <p className="m-0 text-fg-muted">تعذّر تحميل برامجك الآن.</p>
          {onRetry ? (
            <Button variant="soft" size="sm" onClick={onRetry}>
              إعادة المحاولة
            </Button>
          ) : null}
        </div>
      ) : programs.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <p className="m-0 text-fg-muted">
            {ended.length > 0 ? "لا يوجد برنامج فعّال حالياً. برامجك التي انتهى وصولها أدناه." : "لا يوجد برنامج قيد التعلّم حالياً."}
          </p>
          <ButtonLink href={routes.search} variant="soft" size="sm">
            تصفّح البرامج
          </ButtonLink>
        </div>
      ) : (
        <div className="@container">
          <ul className="m-0 flex list-none flex-col p-0">
            {shown.map((program, index) => (
              <ProgramRow key={program.id} program={program} index={index} />
            ))}
          </ul>
          {hidden > 0 ? (
            <Button variant="ghost" size="sm" className="mt-3" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
              <ChevronDown className={cn("size-4 fill-none transition-transform", expanded && "rotate-180")} aria-hidden="true" />
              {expanded ? "عرض أقل" : `عرض ${hidden} برامج أخرى`}
            </Button>
          ) : null}
        </div>
      )}
      {endedSection}
    </DashboardPanel>
  );
}

function EndedPrograms({ programs }: { programs: readonly LearningProgram[] }) {
  const hidden = programs.length - VISIBLE_ROWS;
  return (
    <section aria-labelledby="ended-programs-title" className="@container mt-6 border-t border-line pt-5">
      <h3 id="ended-programs-title" className="m-0 mb-4 text-base font-bold">
        انتهى الوصول
      </h3>
      <ul className="m-0 flex list-none flex-col p-0">
        {programs.slice(0, VISIBLE_ROWS).map((program, index) => (
          <ProgramRow key={program.id} program={program} index={index} />
        ))}
      </ul>
      {hidden > 0 ? (
        <ButtonLink href={routes.studentEndedAccess} variant="ghost" size="sm" className="mt-3">
          كل البرامج المنتهية ({programs.length})
        </ButtonLink>
      ) : null}
    </section>
  );
}

function ProgramRow({ program, index }: { program: LearningProgram; index: number }) {
  const latin = startsWithLatin(program.title);
  const expired = program.status === "expired";
  const Icon = TYPE_ICONS[program.typeLabel] ?? BookOpen;

  return (
    <li
      className="grid grid-cols-[48px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 border-t border-line py-3 first:border-t-0 first:pt-0 last:pb-0 @2xl:grid-cols-[48px_minmax(0,1.4fr)_minmax(140px,1fr)_auto]"
    >
      {program.image ? (
        <Image
          src={program.image}
          alt=""
          width={48}
          height={48}
          sizes="48px"
          className="size-12 rounded-photo object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className={cn("grid size-12 place-items-center rounded-photo text-ink", brandBg[brandColorAt(index)])}
        >
          <Icon className="size-5 fill-none" />
        </span>
      )}
      <div className="min-w-0">
        <h3
          dir={latin ? "ltr" : "auto"}
          className={cn("m-0 truncate leading-6 font-semibold", latin && "text-right")}
        >
          {program.title}
        </h3>
        <p className="m-0 text-[13px] leading-5 text-fg-muted">
          {program.typeLabel}
          {program.instructor ? (
            <>
              ، <bdi>{program.instructor}</bdi>
            </>
          ) : null}
        </p>
        {expired ? (
          <p className="m-0 mt-1">
            <span className="ma-tag ma-tag--soft">
              {program.expiresAt ? `انتهى الوصول في ${formatDate(program.expiresAt)}` : "انتهى الوصول"}
            </span>
          </p>
        ) : null}
      </div>
      <div className="col-span-2 min-w-0 @2xl:col-auto">
        <LearningProgress percent={program.progress} />
      </div>
      <div className="col-span-2 @2xl:col-auto">
        {program.detailsHref ? (
          <ButtonLink href={program.detailsHref} variant="soft" size="sm">
            عرض التفاصيل
          </ButtonLink>
        ) : (program.entitlementId || program.lmsCourseId) && !expired ? (
          <ContinueLearningButton
            entitlementId={program.entitlementId}
            lmsCourseId={program.lmsCourseId}
            title={program.title}
            variant="soft"
            size="sm"
            block={false}
            label={program.progress > 0 ? "كمّل" : "ابدأ"}
          />
        ) : (
          <ButtonLink href={expired ? routes.studentEndedAccess : routes.studentAccess} variant="soft" size="sm">
            عرض
          </ButtonLink>
        )}
      </div>
    </li>
  );
}
