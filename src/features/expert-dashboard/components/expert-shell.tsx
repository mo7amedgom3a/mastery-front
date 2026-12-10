"use client";

import type { ReactNode } from "react";

import { DashboardShell } from "@/components/dashboard-shell/dashboard-shell";
import { routes } from "@/config/routes";

import { ExpertCopilotHost } from "../copilot/copilot-launcher";
import { ExpertSidebarCard } from "./expert-account";
import { ExpertGate } from "./expert-gate";
import { ExpertNav } from "./expert-nav";
import { ExpertSearch } from "./expert-search";
import { ExpertTopbar } from "./expert-topbar";

/** The expert dashboard's shell: the same frame as the student dashboard (`DashboardShell`). */
export function ExpertShell({ children }: { children: ReactNode }) {
  return (
    <DashboardShell
      sidebarId="expert-sidebar"
      label="لوحة الخبير"
      homeHref={routes.expertDashboard}
      subtitle="لوحة الخبير"
      nav={(onNavigate) => <ExpertNav onNavigate={onNavigate} />}
      footer={<ExpertSidebarCard />}
      topbar={({ open, openMenu, openSearch }) => (
        <ExpertTopbar open={open} onOpenMenu={openMenu} onOpenSearch={openSearch} />
      )}
      search={(onClose) => <ExpertSearch onClose={onClose} />}
    >
      <ExpertGate>
        {children}
        <ExpertCopilotHost />
      </ExpertGate>
    </DashboardShell>
  );
}
