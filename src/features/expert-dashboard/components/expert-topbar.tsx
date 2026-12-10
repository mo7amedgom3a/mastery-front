"use client";

import { ChevronLeft, Menu, Search } from "lucide-react";
import { usePathname } from "next/navigation";

import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";

import { ExpertCopilotButton } from "../copilot/copilot-launcher";
import { ExpertAccountMenu } from "./expert-account";
import { expertNavLabel } from "./expert-nav";

type ExpertTopbarProps = { open: boolean; onOpenMenu: () => void; onOpenSearch: () => void };

/** Slim topbar like the student one: breadcrumb, search, theme and the expert's account menu. */
export function ExpertTopbar({ open, onOpenMenu, onOpenSearch }: ExpertTopbarProps) {
  const pathname = usePathname();
  const home = pathname === routes.expertDashboard;
  const label = home ? "لوحة الخبير" : expertNavLabel(pathname);
  return (
    <header className="sticky top-0 z-40 flex h-[var(--header-h)] items-center gap-2 border-b border-line bg-surface/90 px-[clamp(16px,2vw,32px)] backdrop-blur-md">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-expanded={open}
        aria-controls="expert-sidebar"
        aria-label="فتح القائمة"
        className="ma-btn ma-btn--bare ma-btn--icon size-11 lg:hidden"
      >
        <Menu aria-hidden="true" className="size-5 fill-none" />
      </button>
      <nav aria-label="مسار الصفحة" className="flex min-w-0 items-center gap-1.5 text-sm text-fg-muted">
        {home ? null : (
          <>
            <AppLink href={routes.expertDashboard} className="shrink-0 no-underline hover:text-fg">لوحة الخبير</AppLink>
            <ChevronLeft aria-hidden="true" className="size-3.5 shrink-0 fill-none" />
          </>
        )}
        <span aria-current="page" className="truncate font-semibold text-fg">{label}</span>
      </nav>
      <div className="ms-auto flex items-center gap-0.5">
        <button
          type="button"
          onClick={onOpenSearch}
          aria-haspopup="dialog"
          aria-label="البحث في لوحة الخبير"
          className="ma-btn ma-btn--bare ma-btn--icon size-11"
        >
          <Search aria-hidden="true" className="size-5 fill-none" />
        </button>
        <ExpertCopilotButton />
        <ThemeToggle className="max-lg:hidden" />
        <ExpertAccountMenu />
      </div>
    </header>
  );
}
