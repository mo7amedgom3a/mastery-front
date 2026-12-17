"use client";

import type { ReactNode } from "react";

import { DashboardShell } from "@/components/dashboard-shell/dashboard-shell";
import { HeaderAccount } from "@/components/layout/header-account";
import { routes } from "@/config/routes";
import { useActivityHeartbeat } from "@/features/student-insights/model/use-activity-heartbeat";

import { SidebarPlan } from "./sidebar-plan";
import { StudentNav } from "./student-nav";
import { StudentSearch } from "./student-search";
import { StudentTopbar } from "./student-topbar";

/**
 * The student area's shell (`DashboardShell`): grouped nav, plan footer, search, and the topbar
 * with cart and account. It replaces the marketing site header/footer on `/students/*`.
 */
export function StudentShell({ children }: { children: ReactNode }) {
  useActivityHeartbeat();

  return (
    <DashboardShell
      sidebarId="student-sidebar"
      label="لوحة الطالب"
      homeHref={routes.studentHome}
      subtitle="لوحة الطالب"
      nav={(onNavigate, railed) => <StudentNav onNavigate={onNavigate} collapsed={railed} />}
      collapsibleKey="ma:student-sidebar-collapsed"
      footer={<SidebarPlan />}
      drawerExtra={<HeaderAccount placement="drawer" />}
      topbar={({ open, openMenu, openSearch }) => (
        <StudentTopbar open={open} onOpenMenu={openMenu} onOpenSearch={openSearch} />
      )}
      sidebarSearch={false}
      search={(onClose) => <StudentSearch onClose={onClose} />}
    >
      {children}
    </DashboardShell>
  );
}
