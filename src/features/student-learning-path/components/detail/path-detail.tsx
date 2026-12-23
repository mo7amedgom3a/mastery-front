"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, LoaderCircle, Map as MapIcon, Pause, Pencil, Play, Rows3, SlidersHorizontal, Undo2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { Button, ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import type { OfferPlan } from "@/features/subscriptions/model/plan-offer";
import { ApiError } from "@/lib/api/client";
import { learningPathQueries, type LearningPath, type LearningPathEditOp, type LearningPathStep } from "@/lib/api/learning-paths";
import { cn } from "@/lib/cn";
import { formatCalendarDate, formatCount, formatNumber } from "@/lib/format";

import { countedSteps, doneCount, STAGE_FORMS, stagesOf } from "../../model/path";
import { reschedule } from "../../model/schedule";
import { isRunning } from "../../model/status";
import { usePathActions, type LastEdit } from "../../model/use-path-actions";
import { money } from "../../ui/price-line";
import { ProgressCount } from "../../ui/progress-count";
import { StatusChip } from "../../ui/status-chip";
import { StepLegend } from "../../ui/step-type-icon";
import { AiEditBox } from "../builder/ai-edit-box";
import { ChangeList } from "../builder/change-list";
import { ConsultationSuggestions } from "../builder/consultation-suggestions";
import { DecisionBar } from "../builder/decision-bar";
import { LibraryPicker, type PickTarget } from "../builder/library-picker";
import { CustomizeSheet } from "./customize-sheet";
import { PurchaseSummary } from "./purchase-summary";
import { PendingScheduleCard, ScheduleCard } from "./schedule-card";
import { StageRoadmap } from "./stage-roadmap";
import { StageSection } from "./stage-section";
import { StepDetailsSheet } from "./step-details-sheet";
import type { StepHandlers } from "./step-row";
import { WhyPanel } from "./why-panel";

// The map (ELK + xyflow) loads only when the student opens it.
const PathCanvas = dynamic(() => import("../canvas/path-canvas").then((module) => module.PathCanvas), {
  ssr: false,
  loading: () => <Skeleton className="h-[70svh] min-h-[26rem]" />,
});

type View = "list" | "map";

/** The op that undoes a single edit, from the path as it was before it. */
function undoOf(edit: LastEdit, before: LearningPath): LearningPathEditOp | null {
  if (edit.ops.length !== 1 || edit.changes.length !== 1) return null;
  const [op] = edit.ops;
  const [change] = edit.changes;
  if (op.op === "include") return { op: "include", step_id: op.step_id, included: !op.included };
  if (change.change === "added") return { op: "remove", step_id: change.step_id };
  if (change.change === "swapped" && op.step_id) {
    const old = before.steps.find((step) => step.step_id === op.step_id);
    return old?.product_id ? { op: "swap", step_id: change.step_id, product_id: old.product_id } : null;
  }
  if (change.change === "removed" && op.step_id) {
    const ordered = [...before.steps].sort((a, b) => a.position - b.position);
    const index = ordered.findIndex((step) => step.step_id === op.step_id);
    const old = ordered[index];
    if (!old) return null;
    const previous = index > 0 && ordered[index - 1].phase === old.phase ? ordered[index - 1] : null;
    const next = ordered[index + 1]?.phase === old.phase ? ordered[index + 1] : null;
    return {
      op: "insert",
      product_id: old.product_id,
      lab_slug: old.lab_slug,
      title: old.product_id ? null : old.title,
      phase: old.phase,
      after_step_id: previous?.step_id ?? null,
      before_step_id: previous ? null : (next?.step_id ?? null),
    };
  }
  return null;
}

function Header({ path, editing, actions }: { path: LearningPath; editing: boolean; actions: ReturnType<typeof usePathActions> }) {
  const counted = countedSteps(path).length;
  const running = isRunning(path.status) || path.status === "completed";
  const stages = new Set(path.steps.map((step) => step.phase)).size;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
        <StatusChip status={path.status} />
        {path.version > 1 ? <span>النسخة {formatNumber(path.version)}</span> : null}
        {path.track_label ? <span>· {path.track_label}</span> : null}
      </div>
      <h2 className="m-0 text-2xl leading-[1.4] font-bold">{path.title}</h2>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-fg-muted">
        {running ? <ProgressCount done={doneCount(path)} total={counted} className="w-48" /> : <span>{formatCount(counted, { one: "خطوة واحدة", two: "خطوتان", few: "خطوات", many: "خطوة" })}</span>}
        <span>{formatCount(stages, STAGE_FORMS)}</span>
        {path.weekly_hours ? <span>{formatNumber(path.weekly_hours)} ساعة أسبوعيًا</span> : null}
      </div>
      {!editing ? (
        <div className="flex flex-wrap gap-2">
          {path.status === "proposed" ? (
            <>
              <Button disabled={actions.busy} onClick={() => actions.accept.mutate(path.path_id)}>
                {actions.accept.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Play aria-hidden="true" className="size-4 fill-none rtl:-scale-x-100" />}
                ابدأ المسار مجانًا
              </Button>
              <ButtonLink variant="soft" href={routes.studentLearningPathEdit(path.path_id)}>
                <Pencil aria-hidden="true" className="size-4 fill-none" />
                خصّص المسار
              </ButtonLink>
            </>
          ) : null}
          {path.status === "draft" ? (
            <ButtonLink href={routes.studentLearningPathEdit(path.path_id)}>
              <Pencil aria-hidden="true" className="size-4 fill-none" />
              متابعة التعديل
            </ButtonLink>
          ) : null}
          {isRunning(path.status) ? (
            <Button variant="soft" disabled={actions.busy} onClick={() => actions.startEditing.mutate(path.path_id)}>
              {actions.startEditing.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Pencil aria-hidden="true" className="size-4 fill-none" />}
              تعديل المسار
            </Button>
          ) : null}
          {path.status === "active" ? (
            <Button variant="ghost" disabled={actions.busy} onClick={() => actions.pause.mutate(path.path_id)}>
              <Pause aria-hidden="true" className="size-4 fill-none" />
              إيقاف مؤقت
            </Button>
          ) : null}
          {path.status === "paused" ? (
            <Button disabled={actions.busy} onClick={() => actions.resume.mutate(path.path_id)}>
              <Play aria-hidden="true" className="size-4 fill-none rtl:-scale-x-100" />
              استئناف المسار
            </Button>
          ) : null}
        </div>
      ) : null}
      {path.status === "proposed" && !editing ? <p className="m-0 text-xs text-fg-muted">بدء المسار مجاني: نضيف خطواته إلى خطتك، وتشتري ما تحتاجه لاحقًا من «تكلفة المسار».</p> : null}
    </div>
  );
}

/** Phones: the cost, the finish date and the one next action, always in reach. */
function SummaryBar({ path, finish, actions }: { path: LearningPath; finish: string | null; actions: ReturnType<typeof usePathActions> }) {
  const lastStage = Math.max(...path.steps.map((step) => step.phase));
  let action: ReactNode = null;
  if (path.status === "proposed") {
    action = (
      <Button size="sm" disabled={actions.busy} onClick={() => actions.accept.mutate(path.path_id)}>
        ابدأ مجانًا
      </Button>
    );
  } else if (isRunning(path.status) && path.pricing.to_buy_count > 0) {
    action = (
      <Button size="sm" disabled={actions.busy} onClick={() => actions.cart.mutate({ pathId: path.path_id, phase: lastStage })}>
        أضف إلى السلة
      </Button>
    );
  } else if (path.status === "draft") {
    action = (
      <ButtonLink size="sm" href={routes.studentLearningPathEdit(path.path_id)}>
        متابعة التعديل
      </ButtonLink>
    );
  }
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur lg:hidden">
      <div className="flex min-w-0 flex-col text-sm leading-5">
        <strong>{path.pricing.total > 0 ? money(path.pricing.total, path.currency_code) : "بدون تكلفة إضافية"}</strong>
        {finish ? <span className="text-xs text-fg-muted">ينتهي {formatCalendarDate(finish)}</span> : null}
      </div>
      {action}
    </div>
  );
}

/**
 * One path. View mode: the stages as a list or a map, the cost and the next action. Edit mode (the
 * builder): tick, remove, swap and add steps, consultations and AI edits, with one decision at the end.
 */
export function PathDetail({ pathId, editing, offerPlans }: { pathId: string; editing: boolean; offerPlans: readonly OfferPlan[] }) {
  const router = useRouter();
  const query = useQuery(learningPathQueries.path(pathId));
  const actions = usePathActions();
  const [view, setView] = useState<View>("list");
  const [details, setDetails] = useState<LearningPathStep | null>(null);
  const [pick, setPick] = useState<PickTarget | null>(null);
  const [customize, setCustomize] = useState(false);
  /** The path as it was before the last edit, to undo it. */
  const [before, setBefore] = useState<LearningPath | null>(null);
  const path = query.data;
  const stages = useMemo(() => (path ? stagesOf(path) : []), [path]);

  // The builder on a running path works on its draft (made once, or the one already open).
  const { mutate: fork } = actions.startEditing;
  const forked = useRef(false);
  useEffect(() => {
    if (!editing || !path || !isRunning(path.status) || forked.current) return;
    forked.current = true;
    fork(path.path_id);
  }, [editing, path, fork]);

  if (query.isPending) return <Skeleton className="h-96" />;
  if (query.isError || !path) {
    const missing = query.error instanceof ApiError && (query.error.status === 404 || query.error.status === 403);
    return (
      <EmptyState
        icon={MapIcon}
        title={missing ? "لم نجد هذا المسار" : "تعذّر تحميل المسار"}
        action={
          missing ? (
            <ButtonLink href={routes.studentLearningPath()}>كل مساراتي</ButtonLink>
          ) : (
            <Button variant="soft" onClick={() => void query.refetch()}>
              إعادة المحاولة
            </Button>
          )
        }
      />
    );
  }
  if (editing && isRunning(path.status)) {
    return (
      <p role="status" className="m-0 flex items-center gap-2 rounded-panel border border-line p-5">
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        نجهّز نسخة للتعديل؛ يبقى مسارك النشط كما هو حتى تقرّر.
      </p>
    );
  }
  const canEdit = editing && (path.status === "draft" || path.status === "proposed");

  const run = (ops: LearningPathEditOp[], source: "student" | "agent_edit" = "student") => {
    setBefore(path);
    actions.edit.mutate({ path, ops, source });
  };
  const handlers: StepHandlers = {
    editing: canEdit,
    busy: actions.busy,
    onDetails: setDetails,
    ...(canEdit
      ? {
          onToggle: (step: LearningPathStep, included: boolean) => run([{ op: "include", step_id: step.step_id, included }]),
          onRemove: (step: LearningPathStep) => run([{ op: "remove", step_id: step.step_id }]),
          onSwap: (step: LearningPathStep) => setPick({ mode: "swap", replace: step }),
          onInsert: (phase: number, after: LearningPathStep | null) => setPick({ mode: "insert", phase, after }),
        }
      : {}),
  };
  const onPick = ({ productId }: { productId: string }) => {
    if (!pick) return;
    if (pick.mode === "swap") {
      run([{ op: "swap", step_id: pick.replace.step_id, product_id: productId }]);
    } else {
      const first = stages.find((stage) => stage.phase === pick.phase)?.steps[0];
      run([
        {
          op: "insert",
          product_id: productId,
          phase: pick.phase,
          after_step_id: pick.after?.step_id ?? null,
          before_step_id: pick.after ? null : (first?.step_id ?? null),
        },
      ]);
    }
    setPick(null);
  };

  const lastEdit = actions.lastEdit;
  const undo = lastEdit && before && before.path_id === path.path_id ? undoOf(lastEdit, before) : null;
  const finish = reschedule(path, path.weekly_hours).finish;
  const backHref = path.status === "draft" && path.supersedes_path_id ? routes.studentLearningPathDetail(path.supersedes_path_id) : routes.studentLearningPath();

  return (
    <div className="flex flex-col gap-5 pb-24 lg:pb-0">
      <nav className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link href={backHref} className="inline-flex items-center gap-1.5 text-fg-muted no-underline hover:text-fg">
          <ArrowRight aria-hidden="true" className="size-4" />
          {path.status === "draft" ? "المسار النشط" : "كل مساراتي"}
        </Link>
        {editing ? (
          <span className="font-bold text-accent">وضع التعديل</span>
        ) : (
          <ButtonLink href={routes.studentPlanner()} variant="ghost" size="sm">
            <CalendarDays aria-hidden="true" className="size-4" />
            خطة التعلّم
          </ButtonLink>
        )}
      </nav>

      {actions.notice ? (
        <p role={actions.notice.tone === "error" ? "alert" : "status"} className={actions.notice.tone === "error" ? "m-0 text-coral" : "m-0 text-green"}>
          {actions.notice.text}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-5">
          <Header path={path} editing={editing} actions={actions} />
          {!editing ? <WhyPanel path={path} /> : null}
          {canEdit ? <AiEditBox path={path} busy={actions.busy} onApply={(ops) => run(ops, "agent_edit")} /> : null}

          {lastEdit && canEdit && lastEdit.changes.length > 0 ? (
            <div role="status" className="flex flex-col gap-2 rounded-panel border border-line bg-surface-alt/60 p-3">
              <ChangeList changes={lastEdit.changes} before={lastEdit.before} after={lastEdit.after} currency={path.currency_code} />
              {lastEdit.warnings.map((warning) => (
                <p key={warning.phase} className="m-0 text-sm text-coral">
                  المرحلة {formatNumber(warning.phase)} تتجاوز ميزانيتك الشهرية: {money(warning.amount, path.currency_code)} مقابل {money(warning.budget, path.currency_code)}.
                </p>
              ))}
              <div className="flex gap-2">
                {undo ? (
                  <Button size="sm" variant="ghost" disabled={actions.busy} onClick={() => run([undo])}>
                    <Undo2 aria-hidden="true" className="size-4" />
                    تراجع
                  </Button>
                ) : null}
                <Button size="sm" variant="ghost" onClick={() => actions.setLastEdit(null)}>
                  إخفاء
                </Button>
              </div>
            </div>
          ) : null}

          <StageRoadmap stages={stages} />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" aria-label="طريقة العرض" className="inline-flex rounded-full border border-line p-1">
              {(
                [
                  ["list", "القائمة", Rows3],
                  ["map", "الخريطة", MapIcon],
                ] as const
              ).map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={view === key}
                  onClick={() => setView(key)}
                  className={cn("inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-sm", view === key ? "bg-accent text-on-accent" : "text-fg-muted hover:text-fg")}
                >
                  <Icon aria-hidden="true" className="size-4 fill-none" />
                  {label}
                </button>
              ))}
            </div>
            {view === "list" ? <StepLegend kinds={path.steps.map((step) => step.kind)} /> : null}
          </div>

          {view === "map" ? (
            <PathCanvas path={path} stages={stages} handlers={handlers} onFallback={() => setView("list")} />
          ) : (
            <div className="flex flex-col gap-3">
              {stages.map((stage) => (
                <StageSection key={stage.phase} stage={stage} currency={path.currency_code} handlers={handlers} running={isRunning(path.status)} defaultOpen={canEdit || stage.status === "current" || stages.length <= 2} />
              ))}
            </div>
          )}

          {canEdit ? (
            <ConsultationSuggestions
              path={path}
              stages={stages}
              busy={actions.busy}
              onAdd={(productId, phase) => run([{ op: "insert", product_id: productId, phase, after_step_id: stages.find((stage) => stage.phase === phase)?.steps.at(-1)?.step_id ?? null }])}
            />
          ) : null}
        </div>

        <aside className="flex flex-col gap-3 lg:sticky lg:top-[calc(var(--header-h)+1rem)]">
          {canEdit ? <DecisionBar path={path} actions={actions} /> : null}
          {!editing && isRunning(path.status) ? <ScheduleCard path={path} /> : null}
          {path.status === "proposed" || path.status === "draft" ? (
            <PendingScheduleCard path={path} addToCalendar={actions.addToCalendar} onAddToCalendar={actions.setAddToCalendar} />
          ) : null}
          <PurchaseSummary path={path} stages={stages} actions={actions} offerPlans={offerPlans} />
          {!editing && path.status !== "completed" && path.status !== "archived" ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="soft" size="sm" onClick={() => setCustomize(true)}>
                <SlidersHorizontal aria-hidden="true" className="size-4 fill-none" />
                تخصيص الوقت والميزانية
              </Button>
              {path.status !== "draft" ? (
                <Button variant="ghost" size="sm" disabled={actions.busy} onClick={() => actions.archive.mutate(path.path_id)}>
                  أرشفة
                </Button>
              ) : null}
            </div>
          ) : null}
          {!editing && stages.length > 0 ? <p className="m-0 text-xs text-fg-muted">{formatCount(stages.length, STAGE_FORMS)}{finish ? ` · ينتهي ${formatCalendarDate(finish)}` : ""}</p> : null}
        </aside>
      </div>

      {!canEdit ? <SummaryBar path={path} finish={finish} actions={actions} /> : null}

      <StepDetailsSheet step={details} currency={path.currency_code} handlers={handlers} onClose={() => setDetails(null)} />
      {canEdit ? <LibraryPicker key={pick ? JSON.stringify(pick.mode === "swap" ? pick.replace.step_id : [pick.phase, pick.after?.step_id]) : "closed"} path={path} target={pick} busy={actions.busy} onPick={onPick} onClose={() => setPick(null)} /> : null}
      <CustomizeSheet
        key={`${path.path_id}-${path.revision}`}
        path={path}
        open={customize}
        onClose={() => setCustomize(false)}
        onPath={(next) => {
          router.push(routes.studentLearningPathDetail(next.path_id));
        }}
      />
    </div>
  );
}
