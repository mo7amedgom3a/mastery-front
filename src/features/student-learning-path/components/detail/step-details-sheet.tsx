"use client";

import { ExternalLink, Replace, Trash2 } from "lucide-react";
import type { ReactNode } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import type { LearningPathStep } from "@/lib/api/learning-paths";
import { formatCalendarDate, formatCount, formatNumber } from "@/lib/format";

import { HOUR_FORMS, STEP_KIND_LABELS, STEP_STATUS_LABELS, stepHref } from "../../model/labels";
import { isDone, needsBuying } from "../../model/path";
import { money } from "../../ui/price-line";
import { Sheet } from "../../ui/sheet";
import { StepTypeIcon } from "../../ui/step-type-icon";
import { canRemove, canSwap, canUntick, type StepHandlers } from "./step-row";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line py-2 text-sm last:border-0">
      <dt className="text-fg-muted">{label}</dt>
      <dd className="m-0 text-end">{children}</dd>
    </div>
  );
}

/** «عرض التفاصيل»: why the step is here, what it fixes, its price and dates, and what the student can do with it. */
export function StepDetailsSheet({
  step,
  currency,
  handlers,
  onClose,
}: {
  step: LearningPathStep | null;
  currency: string;
  handlers: StepHandlers;
  onClose: () => void;
}) {
  const href = step ? stepHref(step) : null;
  const act = (fn?: (s: LearningPathStep) => void) => () => {
    if (!step || !fn) return;
    onClose();
    fn(step);
  };
  return (
    <Sheet
      open={step !== null}
      onClose={onClose}
      title={step?.title ?? ""}
      footer={
        step ? (
          <div className="flex flex-wrap gap-2">
            {href ? (
              <ButtonLink href={href} size="sm">
                <ExternalLink aria-hidden="true" className="size-4 fill-none" />
                {step.kind === "consultation" ? "احجز" : step.owned || step.kind === "lab" ? "افتح" : "صفحة المنتج"}
              </ButtonLink>
            ) : null}
            {handlers.editing && canSwap(step) && handlers.onSwap ? (
              <Button size="sm" variant="soft" disabled={handlers.busy} onClick={act(handlers.onSwap)}>
                <Replace aria-hidden="true" className="size-4 fill-none" />
                استبدال
              </Button>
            ) : null}
            {handlers.editing && canRemove(step) && handlers.onRemove ? (
              <Button size="sm" variant="ghost" disabled={handlers.busy} onClick={act(handlers.onRemove)}>
                <Trash2 aria-hidden="true" className="size-4 fill-none" />
                حذف من المسار
              </Button>
            ) : null}
            {handlers.editing && canUntick(step) && handlers.onToggle ? (
              <Button size="sm" variant="ghost" disabled={handlers.busy} onClick={() => { onClose(); handlers.onToggle?.(step, !step.included); }}>
                {step.included ? "لا تعتمدها في المسار" : "اعتمدها في المسار"}
              </Button>
            ) : null}
          </div>
        ) : null
      }
    >
      {step ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <StepTypeIcon kind={step.kind} />
            <span className="text-sm text-fg-muted">
              {STEP_KIND_LABELS[step.kind] ?? step.kind} · المرحلة {formatNumber(step.phase)}
            </span>
          </div>
          {step.rationale ? (
            <section className="flex flex-col gap-1">
              <h3 className="m-0 text-sm font-bold">لماذا هذه الخطوة؟</h3>
              <p className="m-0 text-sm leading-7 text-fg-muted">{step.rationale}</p>
            </section>
          ) : null}
          {step.addresses ? (
            <section className="flex flex-col gap-1">
              <h3 className="m-0 text-sm font-bold">تعالج</h3>
              <p className="m-0 text-sm leading-7 text-fg-muted">{step.addresses}</p>
            </section>
          ) : null}
          <dl className="m-0">
            <Fact label="الحالة">
              {step.included ? (STEP_STATUS_LABELS[step.status] ?? step.status) : "غير معتمدة في المسار"}
              {step.progress_percent > 0 && !isDone(step) ? <> · <bdi dir="ltr">{formatNumber(step.progress_percent)}%</bdi></> : null}
            </Fact>
            {step.est_hours ? <Fact label="المدة">{formatCount(Math.round(step.est_hours), HOUR_FORMS)}</Fact> : null}
            {step.target_start ? (
              <Fact label="الموعد">
                {formatCalendarDate(step.target_start)}
                {step.target_end && step.target_end !== step.target_start ? ` – ${formatCalendarDate(step.target_end)}` : ""}
              </Fact>
            ) : null}
            <Fact label="السعر">
              {step.owned ? "مملوكة" : step.via_plan ? "ضمن اشتراكك" : step.list_price ? money(step.list_price, currency) : "مجانية"}
            </Fact>
            {needsBuying(step) ? <Fact label="الشراء">تحتاج لشرائها</Fact> : null}
            {step.source === "student" ? <Fact label="المصدر">أضفتها أنت</Fact> : step.source === "agent_edit" ? <Fact label="المصدر">تعديل بالمساعد</Fact> : null}
          </dl>
        </div>
      ) : null}
    </Sheet>
  );
}
