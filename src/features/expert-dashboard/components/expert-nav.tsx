"use client";

import {
  CalendarDays,
  ClipboardList,
  FileClock,
  GraduationCap,
  LayoutTemplate,
  NotebookPen,
  PencilRuler,
  UserRound,
  House,
  KeyRound,
  MessagesSquare,
  Settings,
  Share2,
  TicketPercent,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import { usePathname } from "next/navigation";

import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

import { useExpert } from "../model/session";

type ExpertNavItem = {
  href: Route;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  /** Needs a consultant profile linked to the expert. */
  consultations?: boolean;
  count?: "changes";
};
type ExpertNavGroup = { label: string; items: readonly ExpertNavItem[] };

export const expertNavGroups: readonly ExpertNavGroup[] = [
  {
    label: "لوحة الخبير",
    items: [{ href: routes.expertDashboard, label: "الرئيسية", icon: House, exact: true }],
  },
  {
    label: "المحتوى",
    items: [
      { href: routes.expertProducts, label: "منتجاتي", icon: GraduationCap },
      { href: routes.expertStudioProfile, label: "الملف الشخصي", icon: UserRound },
      { href: routes.expertStudioPage, label: "صفحتي", icon: LayoutTemplate },
      { href: routes.expertConsultationPages, label: "صفحات الاستشارات", icon: PencilRuler },
      { href: routes.expertBlog, label: "المدونة", icon: NotebookPen },
    ],
  },
  {
    label: "التسويق",
    items: [
      { href: routes.expertShare, label: "روابط المشاركة", icon: Share2 },
      { href: routes.expertCoupons, label: "الكوبونات", icon: TicketPercent },
    ],
  },
  {
    label: "الاستشارات",
    items: [
      { href: routes.expertBookings, label: "الحجوزات", icon: ClipboardList, consultations: true },
      { href: routes.expertCalendar, label: "التقويم", icon: CalendarDays, consultations: true },
      { href: routes.expertServices, label: "استشاراتي المعروضة", icon: MessagesSquare, consultations: true },
    ],
  },
  {
    label: "الحساب",
    items: [
      { href: routes.expertChanges, label: "طلباتي", icon: FileClock, count: "changes" },
      { href: routes.expertSettings, label: "الإعدادات", icon: Settings, consultations: true },
      { href: routes.expertChangePassword, label: "كلمة المرور", icon: KeyRound },
    ],
  },
];

function isCurrent(pathname: string, item: ExpertNavItem): boolean {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/** The nav label for the current page, for the topbar breadcrumb. */
export function expertNavLabel(pathname: string): string {
  for (const group of expertNavGroups) {
    for (const item of group.items) if (isCurrent(pathname, item)) return item.label;
  }
  return "لوحة الخبير";
}

/** Items the signed-in expert can open (consultation pages only with a consultant profile). */
export function useExpertNavGroups(): readonly ExpertNavGroup[] {
  const expert = useExpert();
  const consultations = expert?.has_consultations ?? false;
  return expertNavGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => !item.consultations || consultations) }))
    .filter((group) => group.items.length > 0);
}

/** The expert sidebar's nav, styled like the student one (`StudentNav`). */
export function ExpertNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const expert = useExpert();
  const groups = useExpertNavGroups();
  const counts = { changes: expert?.pending_changes ?? 0 };

  return (
    <nav aria-label="لوحة الخبير" className="flex flex-col gap-4">
      {groups.map((group, groupIndex) => {
        const headingId = `expert-nav-group-${groupIndex}`;
        return (
          <div key={group.label} className={cn("flex flex-col gap-1", groupIndex > 0 && "border-t border-line pt-4")}>
            <h2 id={headingId} className="m-0 px-3 pb-1.5 text-xs leading-5 font-semibold text-fg-muted">
              {group.label}
            </h2>
            <ul aria-labelledby={headingId} className="m-0 flex list-none flex-col gap-0.5 p-0">
              {group.items.map((item) => {
                const current = isCurrent(pathname, item);
                const count = item.count ? counts[item.count] : 0;
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <AppLink
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={current ? "page" : undefined}
                      aria-label={count > 0 ? `${item.label} (${formatNumber(count)})` : undefined}
                      className={cn(
                        "flex min-h-[42px] items-center gap-3 rounded-ctl px-3 text-[15px] font-medium whitespace-nowrap no-underline transition-colors",
                        current ? "bg-fg text-surface" : "text-fg-muted hover:bg-surface hover:text-fg",
                      )}
                    >
                      <Icon aria-hidden="true" className={cn("size-5 shrink-0 fill-none", current ? "text-accent" : "text-current")} />
                      {item.label}
                      {count > 0 ? (
                        <span
                          aria-hidden="true"
                          className={cn(
                            "ms-auto grid min-w-6 place-items-center rounded-full px-1.5 text-xs leading-6 font-bold tabular-nums",
                            current ? "bg-surface/20 text-surface" : "bg-surface text-fg",
                          )}
                        >
                          {formatNumber(count)}
                        </span>
                      ) : null}
                    </AppLink>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
