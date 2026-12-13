"use client";

import { CheckCircle2, Hourglass, ShieldAlert, XCircle } from "lucide-react";

import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import type { MarketerProfile } from "@/lib/api/marketer";

type Partner = MarketerProfile["partner"];

const COPY: Record<string, { icon: typeof Hourglass; tag: string; title: string; text: string }> = {
  pending: {
    icon: Hourglass,
    tag: "قيد المراجعة",
    title: "طلب انضمامك قيد المراجعة",
    text: "استلمنا طلبك وسنرسل لك بريدًا فور الموافقة عليه، ولا حاجة لتقديم طلب جديد.",
  },
  active: {
    icon: CheckCircle2,
    tag: "مقبول",
    title: "أنت مسوّق في ماستري بالفعل",
    text: "تم قبول طلبك وحسابك مفعّل. تابع روابطك وعملاءك وأرباحك من لوحة المسوّق.",
  },
  suspended: {
    icon: ShieldAlert,
    tag: "موقوف",
    title: "حساب المسوّق موقوف حاليًا",
    text: "طلبك مسجّل لدينا، لكن الحساب موقوف مؤقتًا. تواصل مع فريق ماستري لمعرفة التفاصيل.",
  },
  rejected: {
    icon: XCircle,
    tag: "مرفوض",
    title: "لم تتم الموافقة على طلبك",
    text: "راجعنا طلبك السابق ولم تتم الموافقة عليه. للاستفسار تواصل مع فريق ماستري.",
  },
};

/** Shown instead of the application form to someone who already applied (QA BUG-006). */
export function MarketerApplicationStatus({ partner }: { partner: Partner }) {
  const copy = COPY[partner.status] ?? COPY.pending;
  const Icon = copy.icon;
  return (
    <section
      aria-labelledby="marketer-status-title"
      className="mx-auto flex w-full max-w-2xl flex-col items-start gap-4 rounded-panel border border-line bg-surface p-6 md:p-10"
    >
      <Icon aria-hidden="true" className="size-8 fill-none text-accent" />
      <span className="ma-tag">{copy.tag}</span>
      <h1 id="marketer-status-title" className="m-0 text-2xl font-bold">{copy.title}</h1>
      <p className="m-0 max-w-[60ch] text-fg-muted">{copy.text}</p>
      <p className="m-0 text-sm text-fg-muted">
        البريد المسجّل: <bdi dir="ltr">{partner.email}</bdi>
      </p>
      <div className="flex flex-wrap gap-3">
        {partner.status === "active" ? (
          <ButtonLink href={routes.marketerDashboard} variant="primary">لوحة المسوّق</ButtonLink>
        ) : (
          <ButtonLink href={routes.studentSupportNew} variant="primary">تواصل مع الدعم</ButtonLink>
        )}
        <ButtonLink href={routes.marketers} variant="soft">العودة لبرنامج المسوقين</ButtonLink>
      </div>
    </section>
  );
}
