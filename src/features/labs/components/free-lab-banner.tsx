"use client";

import {
  BarChart3,
  Calculator,
  Clock,
  Contact,
  FileSpreadsheet,
  FileText,
  Mail,
  MessageCircle,
  Share2,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";

import { bestScore, type Attempt } from "../model/progress-store";
import type { LabDefinition } from "../model/types";
import { Pill } from "./bits";

/** The work surfaces the free lab walks through (shown as a tool strip beside the pitch). */
const TOOLS: { label: string; icon: LucideIcon }[] = [
  { label: "تيك توك وإنستغرام", icon: Share2 },
  { label: "واتساب", icon: MessageCircle },
  { label: "البريد", icon: Mail },
  { label: "عقد PDF", icon: FileText },
  { label: "Excel بالصيغ", icon: FileSpreadsheet },
  { label: "نظام CRM", icon: Contact },
  { label: "لوحات ومؤشرات", icon: BarChart3 },
  { label: "حاسبات تفاعلية", icon: Calculator },
];

/**
 * The free lab as the hub's first section: a wide card in the spotlight glow the pricing page uses
 * for its featured plan (`.ma-plan-glow`, styles/subscriptions.css), inviting visitors to try a
 * simulation before subscribing.
 */
export function FreeLabBanner({ lab, attempts }: { lab: LabDefinition; attempts: readonly Attempt[] }) {
  const best = bestScore(attempts, lab.slug);
  return (
    <section aria-labelledby="labs-free" className="ma-plan-glow">
      <div className="grid flex-1 gap-6 rounded-panel bg-surface p-6 md:p-8 lg:grid-cols-[1.4fr_1fr] lg:items-center">
        <div className="flex flex-col gap-4">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-coral px-3 py-1 text-[13px] font-bold text-ink">
            <Sparkles className="size-4" aria-hidden /> تجربة مجانية · بدون اشتراك
          </span>
          <h2 id="labs-free" className="m-0 text-2xl leading-[1.45] font-bold md:text-3xl">
            استمتع بتجربة مختلفة عن طريق المحاكاة العملية
          </h2>
          <div className="flex flex-col gap-1.5">
            <h3 className="m-0 text-lg font-bold">{lab.title}</h3>
            <p className="m-0 max-w-[60ch] text-sm leading-7 text-fg-muted">{lab.tagline}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Pill>
              <Clock className="size-3.5" aria-hidden /> {lab.minutes} د
            </Pill>
            <Pill>{lab.difficulty}</Pill>
            <Pill>مجاني للجميع</Pill>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <ButtonLink href={routes.lab(lab.slug)} variant="primary">
              {best == null ? "ابدأ التجربة المجانية" : "أعد التجربة"}
            </ButtonLink>
            {best == null ? (
              <span className="text-[13px] text-fg-muted">بدون تسجيل، ونتيجتك تظهر في النهاية</span>
            ) : (
              <span className="text-[13px] text-fg-muted">
                أفضل نتيجة: <strong className="text-fg tabular-nums">{best}</strong>
              </span>
            )}
          </div>
        </div>
        <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0" aria-label="الأدوات التي ستستخدمها">
          {TOOLS.map(({ label, icon: Icon }) => (
            <li key={label} className="flex items-center gap-2 rounded-photo border border-line bg-surface-alt px-3 py-2.5 text-[13px] font-semibold">
              <Icon className="size-4 shrink-0 text-coral" aria-hidden />
              {label}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
