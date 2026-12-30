import {
  AlertTriangle,
  Award,
  Bell,
  CalendarCheck,
  CalendarClock,
  CalendarX,
  CheckCircle2,
  CircleDollarSign,
  Flag,
  Gift,
  LifeBuoy,
  MessageSquareText,
  Receipt,
  RotateCcw,
  Target,
  TicketPercent,
  Waypoints,
  type LucideIcon,
} from "lucide-react";

import type { CustomerNotification } from "@/lib/api/notifications";

/*
 * How each notification kind looks. Kinds come from the backend (newwebsitebackend
 * `notifications/infrastructure/customer_notices.py`, refunds, planner, affiliates, learning_paths); an unknown kind still renders
 * with the generic bell, so the backend can add kinds before the front knows them.
 */

export type NotificationCategory = "payments" | "support" | "learning" | "consultations" | "other";
export type NotificationTone = "success" | "danger" | "info" | "accent";

export type NotificationKindSpec = {
  icon: LucideIcon;
  category: NotificationCategory;
  tone: NotificationTone;
  /** Important: the same message also goes to the customer's email. */
  important: boolean;
};

const SPECS: Record<string, NotificationKindSpec> = {
  invoice_paid: { icon: Receipt, category: "payments", tone: "success", important: true },
  payment_failed: { icon: AlertTriangle, category: "payments", tone: "danger", important: true },
  subscription_ending: { icon: CalendarClock, category: "payments", tone: "accent", important: true },
  subscription_ended: { icon: CalendarX, category: "payments", tone: "danger", important: true },
  subscription_payment_failed: { icon: AlertTriangle, category: "payments", tone: "danger", important: true },
  installment_upcoming: { icon: CalendarClock, category: "payments", tone: "accent", important: true },
  installment_failed: { icon: AlertTriangle, category: "payments", tone: "danger", important: true },
  installment_paid: { icon: Receipt, category: "payments", tone: "success", important: true },
  refund_status: { icon: RotateCcw, category: "payments", tone: "info", important: true },
  gift_received: { icon: Gift, category: "payments", tone: "accent", important: true },
  gift_accepted: { icon: Gift, category: "payments", tone: "success", important: true },
  affiliate_payout_paid: { icon: CircleDollarSign, category: "payments", tone: "success", important: true },
  support_ticket_created: { icon: LifeBuoy, category: "support", tone: "info", important: true },
  support_agent_replied: { icon: MessageSquareText, category: "support", tone: "accent", important: true },
  support_status_changed: { icon: LifeBuoy, category: "support", tone: "info", important: true },
  support_ticket_resolved: { icon: CheckCircle2, category: "support", tone: "success", important: true },
  certificate_issued: { icon: Award, category: "learning", tone: "accent", important: true },
  certificate_ready: { icon: Award, category: "learning", tone: "success", important: true },
  live_seat_confirmed: { icon: CalendarCheck, category: "learning", tone: "success", important: true },
  live_cohort_dates_set: { icon: CalendarCheck, category: "learning", tone: "info", important: true },
  live_cohort_starting: { icon: CalendarClock, category: "learning", tone: "accent", important: true },
  live_cohort_today: { icon: CalendarClock, category: "learning", tone: "accent", important: true },
  planner_reminder: { icon: CalendarClock, category: "learning", tone: "info", important: false },
  planner_deadline: { icon: Flag, category: "learning", tone: "accent", important: false },
  planner_checkin: { icon: Target, category: "learning", tone: "info", important: false },
  learning_path_ready: { icon: Waypoints, category: "learning", tone: "accent", important: false },
  voucher_issued: { icon: TicketPercent, category: "payments", tone: "success", important: true },
  learning_path_offer: { icon: TicketPercent, category: "learning", tone: "success", important: false },
  learning_path_offer_review: { icon: TicketPercent, category: "learning", tone: "info", important: false },
  learning_path_behind: { icon: CalendarClock, category: "learning", tone: "accent", important: false },
  learning_path_completed: { icon: Award, category: "learning", tone: "success", important: false },
  consultation_confirmed: { icon: CalendarCheck, category: "consultations", tone: "success", important: true },
  consultation_rejected: { icon: CalendarX, category: "consultations", tone: "danger", important: true },
  consultation_cancelled: { icon: CalendarX, category: "consultations", tone: "danger", important: true },
  consultation_reminder: { icon: CalendarClock, category: "consultations", tone: "accent", important: true },
};

const FALLBACK: NotificationKindSpec = { icon: Bell, category: "other", tone: "info", important: false };

export function kindSpec(kind: string): NotificationKindSpec {
  return SPECS[kind] ?? FALLBACK;
}

/** True when this notification was also sent by email (the backend marks it in `data.email`). */
export function wasEmailed(item: CustomerNotification): boolean {
  return item.data?.email === true || kindSpec(item.kind).important;
}

export const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  payments: "المدفوعات والفواتير",
  support: "الدعم الفني",
  learning: "التعلّم والشهادات",
  consultations: "الاستشارات",
  other: "أخرى",
};

/** Icon circle colours per tone (design tokens only). */
export const TONE_CLASSES: Record<NotificationTone, string> = {
  success: "bg-green/20 text-fg",
  danger: "bg-coral/25 text-fg",
  info: "bg-sky/25 text-fg",
  accent: "bg-accent/30 text-fg",
};

const relative = new Intl.RelativeTimeFormat("ar", { numeric: "auto" });
/** Each unit and how many of it make the next one; past five weeks the date is shown instead. */
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["minute", 60],
  ["hour", 24],
  ["day", 7],
  ["week", 5],
];

/** «منذ 5 دقائق», «أمس»… for the last month; null for anything older (the caller shows the date). */
export function relativeTime(iso: string, now: number = Date.now()): string | null {
  let value = (new Date(iso).getTime() - now) / 1000;
  if (!Number.isFinite(value)) return null;
  if (Math.abs(value) < 60) return "الآن";
  value /= 60;
  for (const [unit, size] of STEPS) {
    if (Math.abs(Math.round(value)) < size) return relative.format(Math.round(value), unit);
    value /= size;
  }
  return null;
}
