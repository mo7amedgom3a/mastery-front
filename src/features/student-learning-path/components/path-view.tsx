"use client";

import { BadgePercent, CheckCircle2, Circle, CircleDot, Clock, ExternalLink, Flag, Lightbulb, LoaderCircle, ShoppingCart, Sparkles, Target } from "lucide-react";

import { AppLink } from "@/components/ui/app-link";
import { Button } from "@/components/ui/button";
import type { LearningPath, LearningPathPhase, LearningPathStep } from "@/lib/api/learning-paths";
import { cn } from "@/lib/cn";
import { formatCalendarDate, formatCount, formatDate, formatMoney, formatNumber } from "@/lib/format";

import {
  HOUR_FORMS,
  INSIGHT_KIND_LABELS,
  insightRank,
  nextPurchasePhase,
  PATH_STATUS_LABELS,
  STEP_KIND_LABELS,
  STEP_STATUS_LABELS,
  stepHref,
} from "../model/labels";

export type PathActions = {
  /** The action running on THIS path (its button shows a spinner). */
  busy: "accept" | "cart" | "archive" | null;
  /** Any action running on the page: every button waits. */
  locked: boolean;
  onAccept: () => void;
  onBuyPhase: (phase: number) => void;
  onReplan: () => void;
  onArchive: () => void;
};

function Money({ amount, currency }: { amount: number; currency: string }) {
  return <bdi dir="ltr">{formatMoney(amount, currency)}</bdi>;
}

function StepIcon({ step }: { step: LearningPathStep }) {
  if (step.status === "done") return <CheckCircle2 aria-hidden="true" className="size-5 text-green" />;
  if (step.status === "in_progress") return <CircleDot aria-hidden="true" className="size-5 text-accent" />;
  if (step.kind === "milestone") return <Flag aria-hidden="true" className="size-5 text-fg-muted" />;
  return <Circle aria-hidden="true" className="size-5 text-fg-muted" />;
}

const SCOPE_NOTE = "يسري الخصم على منتجات هذا المسار فقط، ولا يشمل أي منتج آخر في سلتك ولا جلسات الاستشارة.";

/** What the path answers: the pain points and weaknesses (then goals and strengths) the planner found. */
function InsightsBox({ path }: { path: LearningPath }) {
  const insights = path.insights ?? [];
  if (insights.length === 0) return null;
  const items = [...insights].sort((a, b) => insightRank(a.kind) - insightRank(b.kind));
  return (
    <section aria-labelledby={`learning-path-insights-${path.path_id}`} className="flex flex-col gap-2 rounded-panel bg-surface-alt p-3">
      <h3 id={`learning-path-insights-${path.path_id}`} className="m-0 flex items-center gap-2 text-sm font-bold">
        <Lightbulb aria-hidden="true" className="size-4 text-accent" />
        ما فهمناه عنك، وتعالجه هذه الخطة
      </h3>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm leading-6">
        {items.map((item) => (
          <li key={`${item.kind}-${item.text}`} className="flex flex-wrap items-baseline gap-2">
            <span
              className={cn(
                "shrink-0 rounded-full px-2 py-0.5 text-xs",
                item.kind === "pain_point" || item.kind === "weakness" ? "bg-coral/10 text-coral" : item.kind === "strength" ? "bg-green/10 text-green" : "bg-surface text-fg-muted",
              )}
            >
              {INSIGHT_KIND_LABELS[item.kind] ?? item.kind}
            </span>
            <span className="min-w-0 flex-1">{item.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function OfferBox({ path }: { path: LearningPath }) {
  const { offer, offer_preview: preview } = path;
  if (offer?.status === "active" || offer?.status === "redeemed") {
    return (
      <div className="flex flex-col gap-1 rounded-panel border border-green bg-green/5 p-3 text-sm">
        <span className="flex items-center gap-2 font-bold">
          <BadgePercent aria-hidden="true" className="size-4 text-green" />
          خصم شخصي <bdi dir="ltr">{formatNumber(offer.discount_percent)}%</bdi> على منتجات المسار
        </span>
        {offer.coupon_code ? (
          <span>
            الكود: <bdi dir="ltr" className="font-mono font-bold">{offer.coupon_code}</bdi>
            {offer.status === "redeemed" ? " · تم استخدامه" : ""}
          </span>
        ) : null}
        {offer.expires_at && offer.status === "active" ? <span className="text-fg-muted">صالح حتى {formatDate(offer.expires_at)}</span> : null}
        <span className="text-fg-muted">{SCOPE_NOTE}</span>
      </div>
    );
  }
  if (offer?.status === "pending_approval") {
    return (
      <div className="flex items-center gap-2 rounded-panel border border-line p-3 text-sm">
        <Clock aria-hidden="true" className="size-4 text-accent" />
        عرضك الخاص قيد المراجعة، وسنرسل لك إشعارًا فور اعتماده.
      </div>
    );
  }
  if (path.status === "proposed" && preview && preview.percent > 0) {
    return (
      <div className="flex items-center gap-2 rounded-panel border border-dashed border-green p-3 text-sm">
        <Sparkles aria-hidden="true" className="size-4 text-green" />
        {preview.needs_review
          ? "عند بدء المسار نرسل طلب خصم خاص لك للمراجعة."
          : <>عند بدء المسار تحصل على خصم شخصي <bdi dir="ltr">{formatNumber(preview.percent)}%</bdi> على منتجاته. {SCOPE_NOTE}</>}
      </div>
    );
  }
  return null;
}

function PhaseHeader({ phase, path }: { phase: LearningPathPhase; path: LearningPath }) {
  const discounted = phase.offer_total < phase.list_total;
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="m-0 text-base font-bold">
        المرحلة {formatNumber(phase.phase)}
        {phase.starts_on ? <span className="ms-2 text-sm font-normal text-fg-muted">تبدأ {formatCalendarDate(phase.starts_on)}</span> : null}
      </h3>
      {phase.list_total > 0 ? (
        <span className="text-sm">
          {discounted ? (
            <s className="me-2 text-fg-muted">
              <Money amount={phase.list_total} currency={path.currency_code} />
            </s>
          ) : null}
          <strong>
            <Money amount={phase.offer_total} currency={path.currency_code} />
          </strong>
          {path.budget && phase.offer_total_in_budget_currency != null && path.budget.currency !== path.currency_code ? (
            <span className="ms-2 text-fg-muted">
              ≈ <Money amount={phase.offer_total_in_budget_currency} currency={path.budget.currency} />
            </span>
          ) : null}
        </span>
      ) : (
        <span className="text-sm text-fg-muted">بدون تكلفة إضافية</span>
      )}
    </div>
  );
}

function StepRow({ step, currency }: { step: LearningPathStep; currency: string }) {
  const href = stepHref(step);
  return (
    <li className="flex gap-3 py-3">
      <StepIcon step={step} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-surface-alt px-2 py-0.5 text-xs text-fg-muted">{STEP_KIND_LABELS[step.kind] ?? step.kind}</span>
          {href ? (
            <AppLink href={href} className={cn("font-medium text-fg underline-offset-4 hover:underline", step.status === "done" && "text-fg-muted line-through")}>
              {step.title}
              <ExternalLink aria-hidden="true" className="ms-1 inline size-3.5 align-baseline" />
            </AppLink>
          ) : (
            <span className={cn("font-medium", step.status === "done" && "text-fg-muted line-through")}>{step.title}</span>
          )}
          {step.owned && !step.repeatable ? <span className="rounded-full bg-green/10 px-2 py-0.5 text-xs text-green">لديك بالفعل</span> : null}
          {step.repeatable ? <span className="rounded-full bg-accent/10 px-2 py-0.5 text-xs text-accent">جلسة جديدة</span> : null}
        </div>
        {step.addresses ? (
          <p className="m-0 flex items-start gap-1.5 text-sm leading-6">
            <Target aria-hidden="true" className="mt-1 size-3.5 shrink-0 text-accent" />
            <span>
              <span className="text-fg-muted">تعالج: </span>
              {step.addresses}
            </span>
          </p>
        ) : null}
        {step.rationale ? <p className="m-0 text-sm leading-6 text-fg-muted">{step.rationale}</p> : null}
        {step.repeatable ? (
          <p className="m-0 text-xs leading-5 text-fg-muted">كل استشارة حجز جديد مدفوع، حتى لو حجزت مع خبرائنا من قبل. تُحجز من صفحة الخبير ولا تُضاف للسلة.</p>
        ) : null}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-muted">
          <span>{STEP_STATUS_LABELS[step.status] ?? step.status}{step.progress_percent > 0 && step.status !== "done" ? ` · ${formatNumber(step.progress_percent)}%` : ""}</span>
          {step.target_start ? (
            <span>
              {formatCalendarDate(step.target_start)}
              {step.target_end ? ` – ${formatCalendarDate(step.target_end)}` : ""}
            </span>
          ) : null}
          {step.est_hours ? <span>{formatCount(step.est_hours, HOUR_FORMS)} تقريبًا</span> : null}
          {step.list_price && (!step.owned || step.repeatable) ? <Money amount={step.list_price} currency={currency} /> : null}
        </div>
      </div>
    </li>
  );
}

/** The student's path: summary, offer, phases with their steps, and what they can do next. */
export function PathView({ path, actions }: { path: LearningPath; actions: PathActions }) {
  const buyPhase = path.status === "active" ? nextPurchasePhase(path.steps) : null;
  const phases = path.phases.length > 0 ? path.phases : [...new Set(path.steps.map((s) => s.phase))].map((phase) => ({ phase }) as LearningPathPhase);

  return (
    <article aria-labelledby={`learning-path-${path.path_id}`} className="flex flex-col gap-5 rounded-panel border border-line p-4 md:p-5">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
          <span className="rounded-full border border-line px-2 py-0.5">{PATH_STATUS_LABELS[path.status] ?? path.status}</span>
          {path.track_label ? <span>{path.track_label}</span> : null}
          {path.version > 1 ? <span>النسخة {formatNumber(path.version)}</span> : null}
        </div>
        <h2 id={`learning-path-${path.path_id}`} className="m-0 text-2xl leading-[1.4] font-bold">
          {path.title}
        </h2>
        {path.summary ? <p className="m-0 max-w-[70ch] leading-7 text-fg-muted">{path.summary}</p> : null}
        <dl className="m-0 mt-1 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {path.weekly_hours ? (
            <div className="flex gap-1">
              <dt className="text-fg-muted">وقتك الأسبوعي:</dt>
              <dd className="m-0 font-medium">{formatCount(path.weekly_hours, HOUR_FORMS)}</dd>
            </div>
          ) : null}
          {path.budget ? (
            <div className="flex gap-1">
              <dt className="text-fg-muted">ميزانيتك الشهرية:</dt>
              <dd className="m-0 font-medium">
                <Money amount={path.budget.monthly} currency={path.budget.currency} />
              </dd>
            </div>
          ) : null}
          {path.total_list > 0 ? (
            <div className="flex gap-1">
              <dt className="text-fg-muted">تكلفة المسار:</dt>
              <dd className="m-0 font-medium">
                {path.total_offer < path.total_list ? (
                  <s className="me-1 font-normal text-fg-muted">
                    <Money amount={path.total_list} currency={path.currency_code} />
                  </s>
                ) : null}
                <Money amount={path.total_offer} currency={path.currency_code} />
              </dd>
            </div>
          ) : null}
        </dl>
        {path.status === "active" || path.status === "completed" ? (
          <div className="mt-2 flex items-center gap-3">
            <div
              role="progressbar"
              aria-label="تقدّمك في المسار"
              aria-valuenow={path.progress_percent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 flex-1 overflow-hidden rounded-full bg-surface-alt"
            >
              <div className="h-full rounded-full bg-green" style={{ inlineSize: `${path.progress_percent}%` }} />
            </div>
            <bdi dir="ltr" className="text-sm font-medium">{formatNumber(path.progress_percent)}%</bdi>
          </div>
        ) : null}
      </header>

      <InsightsBox path={path} />

      <OfferBox path={path} />

      <ol className="m-0 flex list-none flex-col gap-5 p-0">
        {phases.map((phase) => (
          <li key={phase.phase} className="flex flex-col gap-1 border-s-2 border-line ps-4">
            {path.phases.length > 0 ? <PhaseHeader phase={phase} path={path} /> : <h3 className="m-0 text-base font-bold">المرحلة {formatNumber(phase.phase)}</h3>}
            <ul className="m-0 list-none divide-y divide-line p-0">
              {path.steps
                .filter((step) => step.phase === phase.phase)
                .map((step) => (
                  <StepRow key={step.step_id} step={step} currency={path.currency_code} />
                ))}
            </ul>
          </li>
        ))}
      </ol>

      <footer className="flex flex-wrap items-center gap-2">
        {path.status === "proposed" ? (
          <Button onClick={actions.onAccept} disabled={actions.locked}>
            {actions.busy === "accept" ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <CheckCircle2 aria-hidden="true" className="size-4" />}
            ابدأ المسار وأضفه لخطتي
          </Button>
        ) : null}
        {buyPhase !== null ? (
          <Button onClick={() => actions.onBuyPhase(buyPhase)} disabled={actions.locked}>
            {actions.busy === "cart" ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <ShoppingCart aria-hidden="true" className="size-4" />}
            اشترِ المرحلة {formatNumber(buyPhase)} الآن
          </Button>
        ) : null}
        {path.status === "proposed" || path.status === "active" ? (
          <Button variant="soft" onClick={actions.onReplan} disabled={actions.locked}>
            {path.status === "proposed" ? "اطلب تعديلًا" : "أعد التخطيط"}
          </Button>
        ) : null}
        {path.status === "proposed" || path.status === "active" ? (
          <Button variant="ghost" onClick={actions.onArchive} disabled={actions.locked}>
            {actions.busy === "archive" ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
            أرشفة
          </Button>
        ) : null}
      </footer>
    </article>
  );
}
