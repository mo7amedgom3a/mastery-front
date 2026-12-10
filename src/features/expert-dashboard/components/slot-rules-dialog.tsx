"use client";

import {
  BadgeCheck,
  CalendarX2,
  ChevronDown,
  Clock,
  Eye,
  Globe,
  Hourglass,
  Info,
  Store,
  Undo2,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useRef } from "react";

import type { ExpertProfileResponse } from "@/lib/api/consultations";

export type SlotRules = NonNullable<ExpertProfileResponse["slot_rules"]>;

/** Up to this many consecutive slots per «إضافة» in the calendar. */
export const MAX_NEW_SLOTS = 12;

/** "45 دقيقة", "ساعة", "ساعتان", "3 ساعات", "ساعة و30 دقيقة". */
export function formatMinutes(total: number): string {
  if (total < 60) return `${total} دقيقة`;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  const hoursText = hours === 1 ? "ساعة" : hours === 2 ? "ساعتان" : hours <= 10 ? `${hours} ساعات` : `${hours} ساعة`;
  return minutes ? `${hoursText} و${minutes} دقيقة` : hoursText;
}

function formatHours(hours: number): string {
  return formatMinutes(hours * 60);
}

/**
 * What decides whether a free slot shows on the expert's public page, and how a booking runs once
 * a customer takes it, with the values the platform is configured with.
 */
export function SlotRulesDialog({
  rules,
  bookableServices,
  onClose,
}: {
  rules: SlotRules;
  bookableServices: number;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const close = () => ref.current?.close();
  const visibility = [
    {
      title: `يبدأ بعد ${formatMinutes(rules.booking_lead_minutes)} على الأقل من الآن`,
      body: "يختفي الموعد من صفحتك عندما يقترب موعد بدايته أكثر من ذلك، ليتسع وقت للدفع وتأكيد الحجز. يبقى في تقويمك لكن لا يراه العملاء.",
    },
    {
      title: `مدته ${formatMinutes(rules.session_minutes)} بالضبط`,
      body: "كل موعد جلسة واحدة. المواعيد التي تختلف مدتها (مثلاً بعد تغيير مدة الجلسة) لا تُعرض؛ احذفها وأضف غيرها.",
    },
    {
      title: "في المستقبل ولا يتداخل مع موعد آخر",
      body: "لا يمكن إضافة موعد في وقت مضى. عند إضافة عدة مواعيد نتخطّى الأوقات المتداخلة مع مواعيد موجودة ونضيف الباقي.",
    },
    {
      title: "لديك خدمة استشارة نشطة ومنشورة",
      body:
        bookableServices > 0
          ? "لديك خدمة يمكن حجزها الآن. إن أوقفت كل خدماتك أو لم تُنشر صفحة الاستشارة، تختفي كل مواعيدك من صفحتك."
          : "ليس لديك الآن خدمة يمكن حجزها، لذا لا يرى العملاء أي موعد. فعّل خدمة أو انتظر موافقة الإدارة عليها.",
      warn: bookableServices === 0,
    },
  ];
  const booking = [
    `يمكن للعميل حجز مواعيد متتالية حتى ${formatHours(rules.max_booking_hours)} في الحجز الواحد. وتضيف أنت حتى ${MAX_NEW_SLOTS} موعداً متتالياً في كل مرة.`,
    `أثناء الدفع يُحجز الموعد للعميل ${formatMinutes(rules.hold_minutes)}، ثم يتحرّر إن لم يكتمل الدفع.`,
    `بعد الدفع لديك ${formatHours(rules.approval_timeout_hours)} لقبول الحجز، على أن يكون القبول قبل البداية بـ${formatMinutes(rules.approval_cutoff_minutes)} على الأقل (ولك ${formatMinutes(rules.approval_min_minutes)} على الأقل دائماً). إن لم تقبل في الوقت يُلغى ويُردّ المبلغ.`,
    `يستطيع العميل الإلغاء واسترداد المبلغ حتى ${formatHours(rules.customer_cancel_cutoff_hours)} قبل البداية.`,
    `تفتح غرفة الجلسة قبل البداية بـ${formatMinutes(rules.join_window_minutes)}.`,
  ];

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      aria-labelledby={titleId}
      className="m-auto max-h-[calc(100svh-1rem)] w-[min(38rem,calc(100vw-1rem))] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-panel border border-line-strong bg-surface p-0 text-fg backdrop:bg-ink/70"
    >
      <div className="flex flex-col gap-5 p-4 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id={titleId} className="m-0 text-xl font-bold">
              قواعد المواعيد
            </h2>
            <p className="m-0 text-sm text-fg-muted">متى يظهر الموعد للعملاء، وكيف يسير الحجز بعد ذلك.</p>
          </div>
          <button type="button" onClick={close} aria-label="إغلاق" className="ma-btn ma-btn--bare ma-btn--icon size-10 min-h-10 shrink-0">
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>

        <section className="flex flex-col gap-3" aria-labelledby={`${titleId}-visible`}>
          <h3 id={`${titleId}-visible`} className="m-0 text-base font-bold">
            يظهر الموعد للعملاء عندما:
          </h3>
          <ol className="m-0 flex list-none flex-col gap-3 p-0">
            {visibility.map((rule, index) => (
              <li
                key={rule.title}
                className={`flex gap-3 rounded-panel border p-3 text-sm ${rule.warn ? "border-line-strong bg-surface-alt" : "border-line"}`}
              >
                <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full border border-current text-xs font-bold tabular-nums">
                  {index + 1}
                </span>
                <span className="flex min-w-0 flex-col gap-1">
                  <strong>{rule.title}</strong>
                  <span className="leading-6 text-fg-muted">{rule.body}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section className="flex flex-col gap-2" aria-labelledby={`${titleId}-booking`}>
          <h3 id={`${titleId}-booking`} className="m-0 text-base font-bold">
            بعد الحجز
          </h3>
          <ul className="m-0 flex list-disc flex-col gap-2 ps-5 text-sm leading-6 text-fg-muted">
            {booking.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>

        <p className="m-0 text-xs text-fg-muted">الأوقات كلها بتوقيتك المحلي، ويراها العميل بتوقيته.</p>
        <button type="button" onClick={close} className="ma-btn ma-btn--primary self-start">
          فهمت
        </button>
      </div>
    </dialog>
  );
}

/** One line of the calendar notes: what it is about, and the rule in plain words. */
type CalendarNote = { icon: LucideIcon; title: string; body: string; warn?: boolean };

function calendarNotes(rules: SlotRules, bookableServices: number): CalendarNote[] {
  return [
    {
      icon: Clock,
      title: `كل موعد = جلسة واحدة (${formatMinutes(rules.session_minutes)})`,
      body: `أضف مواعيد متتالية ليحجز العميل جلسة أطول، حتى ${formatHours(rules.max_booking_hours)} في الحجز الواحد.`,
    },
    {
      icon: Eye,
      title: `يرى العملاء ما يبدأ بعد ${formatMinutes(rules.booking_lead_minutes)} من الآن`,
      body: "الموعد الأقرب من ذلك يبقى في تقويمك ويظهر بعلامة «غير ظاهر للعملاء».",
    },
    {
      icon: CalendarX2,
      title: "لا مواعيد في الماضي، ولا تداخل",
      body: "الأوقات الماضية لا تُضاف، والمتداخلة مع مواعيد موجودة نتخطّاها ونضيف الباقي.",
    },
    {
      icon: Hourglass,
      title: `«قيد الدفع» يُقفل الموعد ${formatMinutes(rules.hold_minutes)}`,
      body: "لا يمكن تعديله أو حذفه حتى يكتمل الدفع أو تنتهي المهلة فيتحرّر تلقائياً.",
    },
    {
      icon: BadgeCheck,
      title: `اقبل الحجز خلال ${formatHours(rules.approval_timeout_hours)}`,
      body: `وقبل البداية بـ${formatMinutes(rules.approval_cutoff_minutes)} على الأقل، وإلا يُلغى ويُردّ المبلغ للعميل.`,
    },
    {
      icon: Undo2,
      title: "إلغاء الحجز يردّ المبلغ كاملاً",
      body: `تختار بعده إتاحة الوقت لعملاء آخرين أو حذفه. ويلغي العميل مع الاسترداد حتى ${formatHours(rules.customer_cancel_cutoff_hours)} قبل البداية.`,
    },
    {
      icon: Store,
      title: bookableServices > 0 ? "مواعيدك مرتبطة بخدماتك النشطة" : "لا خدمة نشطة: لا يظهر أي موعد",
      body:
        bookableServices > 0
          ? "إن أوقفت كل خدماتك تختفي المواعيد من صفحتك حتى تفعّل خدمة."
          : "فعّل خدمة استشارة أو انتظر موافقة الإدارة عليها لتظهر مواعيدك.",
      warn: bookableServices === 0,
    },
    {
      icon: Globe,
      title: "الأوقات بتوقيتك المحلي",
      body: `ويراها العميل بتوقيته. تفتح غرفة الجلسة قبل البداية بـ${formatMinutes(rules.join_window_minutes)}.`,
    },
  ];
}

/** The calendar's behaviour as a short list beside the month, with a way into the full rules. */
export function CalendarNotes({
  rules,
  bookableServices,
  onShowRules,
}: {
  rules: SlotRules;
  bookableServices: number;
  onShowRules: () => void;
}) {
  return (
    <details open className="group rounded-panel border border-line">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2 font-bold">
          <Info aria-hidden="true" className="size-4" />
          كيف يعمل التقويم
        </span>
        <ChevronDown aria-hidden="true" className="size-4 transition-transform duration-200 group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-4 border-t border-line p-4">
        <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
          {calendarNotes(rules, bookableServices).map(({ icon: Icon, title, body, warn }) => (
            <li key={title} className={`flex gap-3 rounded-panel p-3 text-sm ${warn ? "border border-line-strong bg-surface-alt" : "bg-surface-alt/60"}`}>
              <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
              <span className="flex min-w-0 flex-col gap-1">
                <strong className="leading-5">{title}</strong>
                <span className="leading-6 text-fg-muted">{body}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-fg-muted">
          <span className="font-bold text-fg">العلامات:</span>
          <span className="flex items-center gap-1.5">
            <span className="ma-tag ma-tag--green">متاح</span> يراه العملاء
          </span>
          <span className="flex items-center gap-1.5">
            <span className="ma-tag ma-tag--soft">غير ظاهر للعملاء</span> قريب جداً أو مدته مختلفة
          </span>
          <span className="flex items-center gap-1.5">
            <span className="ma-tag ma-tag--yellow">قيد الدفع</span> عميل يدفع الآن
          </span>
        </div>
        <button type="button" onClick={onShowRules} className="ma-btn ma-btn--ghost ma-btn--sm self-start">
          كل القواعد بالتفصيل
        </button>
      </div>
    </details>
  );
}
