"use client";

import { ChevronRight, Eye, EyeOff, Monitor, Smartphone } from "lucide-react";
import type { Route } from "next";
import type { ReactNode } from "react";

import { AppLink } from "@/components/ui/app-link";
import { cn } from "@/lib/cn";
import type { ExpertChangeRequest } from "@/lib/api/expert-changes";
import { StatusPill } from "@/features/expert-dashboard/changes-page";
import { AskAiButton } from "@/features/expert-dashboard/copilot/copilot-launcher";
import type { CopilotContext } from "@/features/expert-dashboard/copilot/stream";
import { draftErrorMessage } from "@/features/expert-dashboard/drafts/use-expert-draft";
import { IncomingDraftNotice } from "@/features/expert-dashboard/drafts/draft-bar";

import type { PreviewDevice } from "../preview/use-preview-channel";
import type { SaveState } from "./use-studio-draft";

const SAVE_LABEL: Record<SaveState, string> = {
  saved: "كل التغييرات محفوظة في المسودة",
  dirty: "تغييرات لم تُحفظ بعد",
  saving: "جارٍ الحفظ…",
  error: "تعذّر الحفظ",
  conflict: "تعارض في التعديل",
};

export type StudioTab = { id: string; label: string };

type StudioFrameProps = {
  backHref: Route;
  backLabel: string;
  title: string;
  /** What the page is ("مقال", "صفحة استشارة"…), under the title. */
  kind: string;
  active: ExpertChangeRequest | null;
  lastDecision: ExpertChangeRequest | null;
  saveState: SaveState;
  saveError: unknown;
  /** A problem that blocks submitting (e.g. no title), shown beside the button. */
  problem?: string | null;
  incoming: boolean;
  onLoadIncoming: () => void;
  onKeepMine: () => void;
  onSubmit: () => void;
  /** The editor shows content never saved as a draft (imported from the README): it can be submitted as is. */
  unsent?: boolean;
  submitting: boolean;
  onWithdraw: () => void;
  withdrawing: boolean;
  copilot: CopilotContext;
  copilotSeed: string;
  tabs?: StudioTab[];
  tab?: string;
  onTab?: (id: string) => void;
  showPreview: boolean;
  onTogglePreview: () => void;
  device: PreviewDevice;
  onDevice: (device: PreviewDevice) => void;
  notices?: ReactNode;
  preview: ReactNode;
  children: ReactNode;
};

/**
 * The preview starts open only where it sits beside the editor (lg and up). On a narrow screen it replaces the
 * editor, so a phone opens on the editor and the preview is one tap away.
 */
export function previewOpenByDefault() {
  return typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;
}

/**
 * The expert studio's workspace, laid out like the admin studios: a header with the draft state and actions,
 * the editor, and the real storefront page beside it re-rendering on every change. Saves are private drafts;
 * «إرسال للمراجعة» hands the draft to a Mastery admin, who publishes it.
 */
export function StudioFrame(props: StudioFrameProps) {
  const { active, lastDecision, saveState } = props;
  const pendingReview = active?.status === "submitted" && saveState === "saved";
  const canSubmit = !props.problem && !pendingReview && !props.submitting && (Boolean(active) || saveState === "dirty" || Boolean(props.unsent));
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface/95 px-4 py-2.5 backdrop-blur">
        <AppLink href={props.backHref} className="ma-btn ma-btn--bare ma-btn--sm gap-1 no-underline">
          <ChevronRight aria-hidden className="size-4 fill-none" />
          {props.backLabel}
        </AppLink>
        <div className="min-w-0 flex-1">
          <h1 className="m-0 truncate text-base font-bold">{props.title || "بدون عنوان"}</h1>
          <p className="m-0 flex flex-wrap items-center gap-2 text-xs text-fg-muted">
            <span>{props.kind}</span>
            {active ? <StatusPill status={active.status} /> : <span>المنشور حاليًا</span>}
            <span role="status" className={cn(saveState === "error" || saveState === "conflict" ? "text-danger" : "")}>
              {SAVE_LABEL[saveState]}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AskAiButton context={props.copilot} seed={props.copilotSeed} />
          <button
            type="button"
            className="ma-btn ma-btn--soft ma-btn--sm gap-1.5"
            aria-pressed={props.showPreview}
            onClick={props.onTogglePreview}
          >
            {props.showPreview ? <EyeOff aria-hidden className="size-4 fill-none" /> : <Eye aria-hidden className="size-4 fill-none" />}
            {props.showPreview ? "إخفاء المعاينة" : "المعاينة"}
          </button>
          {active ? (
            <button type="button" className="ma-btn ma-btn--soft ma-btn--sm" disabled={props.withdrawing} onClick={props.onWithdraw}>
              {active.status === "submitted" ? "سحب من المراجعة" : "حذف المسودة"}
            </button>
          ) : null}
          <button
            type="button"
            className="ma-btn ma-btn--primary ma-btn--sm"
            disabled={!canSubmit}
            title={props.problem ?? undefined}
            onClick={props.onSubmit}
          >
            {props.submitting ? "جارٍ الإرسال…" : pendingReview ? "بانتظار المراجعة" : "إرسال للمراجعة"}
          </button>
        </div>
      </header>

      <div className="flex flex-col gap-2 px-4 pt-3 empty:hidden">
        {lastDecision?.status === "rejected" ? (
          <div className="ma-alert ma-alert--warning" role="note">
            <p className="ma-alert__text"><strong>أعاد فريق ماستري آخر نسخة مع ملاحظة:</strong> {lastDecision.decision_note}</p>
          </div>
        ) : null}
        {lastDecision?.status === "stale" ? (
          <div className="ma-alert ma-alert--info" role="note">
            <p className="ma-alert__text">تغيّر المحتوى المنشور قبل اعتماد نسختك السابقة فلم تُطبّق. يعرض المحرر المحتوى الحالي.</p>
          </div>
        ) : null}
        {lastDecision?.status === "approved" && !active ? (
          <div className="ma-alert ma-alert--success" role="note">
            <p className="ma-alert__text">اعتُمدت آخر نسخة أرسلتها وهي منشورة الآن.</p>
          </div>
        ) : null}
        {props.incoming ? <IncomingDraftNotice onLoad={props.onLoadIncoming} onKeep={props.onKeepMine} /> : null}
        {props.saveError ? (
          <div className="ma-alert ma-alert--warning" role="alert"><p className="ma-alert__text">{draftErrorMessage(props.saveError)}</p></div>
        ) : null}
        {props.problem && saveState === "dirty" ? (
          <p className="m-0 text-sm text-danger" role="note">{props.problem}</p>
        ) : null}
        {props.notices}
      </div>

      <div className={cn("grid flex-1 gap-4 p-4", props.showPreview && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]")}>
        <section aria-label="المحرر" className={cn("flex min-w-0 flex-col gap-3", props.showPreview && "max-lg:hidden")}>
          {props.tabs?.length ? (
            <div role="tablist" aria-label="أقسام الاستوديو" className="flex gap-1 border-b border-line">
              {props.tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={props.tab === tab.id}
                  onClick={() => props.onTab?.(tab.id)}
                  className={cn(
                    "-mb-px border-b-2 px-3 py-2 text-sm font-semibold",
                    props.tab === tab.id ? "border-accent text-fg" : "border-transparent text-fg-muted hover:text-fg",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          ) : null}
          <div className="min-w-0 rounded-panel border border-line bg-surface py-4">{props.children}</div>
        </section>
        {props.showPreview ? (
          <section aria-label="المعاينة" className="flex min-w-0 flex-col gap-2 self-start lg:sticky lg:top-[4.5rem]">
            <div className="flex items-center justify-between gap-2">
              <p className="m-0 text-sm text-fg-muted">معاينة حيّة لصفحتك كما ستظهر بعد الاعتماد</p>
              <div className="ma-seg" role="group" aria-label="جهاز المعاينة">
                <button type="button" aria-pressed={props.device === "desktop"} onClick={() => props.onDevice("desktop")} title="سطح المكتب">
                  <Monitor aria-hidden className="size-4 fill-none" />
                </button>
                <button type="button" aria-pressed={props.device === "mobile"} onClick={() => props.onDevice("mobile")} title="الجوال">
                  <Smartphone aria-hidden className="size-4 fill-none" />
                </button>
              </div>
            </div>
            {props.preview}
          </section>
        ) : null}
      </div>
    </div>
  );
}
