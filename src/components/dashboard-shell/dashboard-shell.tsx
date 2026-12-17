"use client";

import { PanelRightClose, PanelRightOpen, Search, X } from "lucide-react";
import type { Route } from "next";
import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AppLink } from "@/components/ui/app-link";
import { cn } from "@/lib/cn";

const DESKTOP_QUERY = "(min-width: 1200px)";
const COLLAPSE_EVENT = "ma:sidebar-collapse";

function subscribeDesktop(onChange: () => void) {
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function subscribeCollapse(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(COLLAPSE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(COLLAPSE_EVENT, onChange);
  };
}

function readCollapsed(key: string | undefined) {
  if (!key) return false;
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false; // Storage blocked: stay expanded.
  }
}

type Controls = { open: boolean; openMenu: () => void; openSearch: () => void; close: () => void };

export type DashboardShellProps = {
  /** Id of the sidebar, referenced by the topbar's menu button (`aria-controls`). */
  sidebarId: string;
  /** Accessible name of the sidebar, e.g. «لوحة الطالب». */
  label: string;
  homeHref: Route;
  /** Line under the brand, e.g. «لوحة الطالب». */
  subtitle: string;
  /** `railed` is true while the desktop sidebar is collapsed to an icon rail (see `collapsible`). */
  nav: (onNavigate: () => void, railed: boolean) => ReactNode;
  /**
   * Adds a button that collapses the desktop sidebar to an icon rail and back. The choice is kept
   * in localStorage under this key. Phones keep the full drawer.
   */
  collapsibleKey?: string;
  /** Pinned under the nav (plan card, profile card …). */
  footer?: ReactNode;
  /** Shown at the end of the scrollable nav on phones only (the account menu). */
  drawerExtra?: ReactNode;
  topbar: (controls: Controls) => ReactNode;
  /** The command palette, mounted only while open. */
  search?: (onClose: () => void) => ReactNode;
  /** Off where the topbar already has the search button, so the page has one. */
  sidebarSearch?: boolean;
  /** Extra layers (e.g. an AI panel) rendered next to the main column. */
  overlay?: ReactNode;
  children: ReactNode;
};

/**
 * The dashboards' shell (student, expert): a full-height sidebar (brand, search, grouped nav,
 * footer) and a slim sticky topbar. Below `lg` the sidebar becomes an off-canvas drawer opened from
 * the topbar. Escape closes the drawer and Ctrl/⌘+K opens search.
 */
export function DashboardShell({
  sidebarId, label, homeHref, subtitle, nav, footer, drawerExtra, topbar, search, sidebarSearch = true, overlay, collapsibleKey, children,
}: DashboardShellProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [open, setOpen] = useState(false);
  // The server renders expanded; the stored choice applies after hydration.
  const collapsed = useSyncExternalStore(subscribeCollapse, () => readCollapsed(collapsibleKey), () => false);
  const desktop = useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP_QUERY).matches, () => false);
  // Only the desktop sidebar becomes a rail; the phone drawer always shows the labels.
  const railed = Boolean(collapsibleKey) && collapsed && desktop;

  const toggleCollapsed = () => {
    if (!collapsibleKey) return;
    try {
      window.localStorage.setItem(collapsibleKey, collapsed ? "0" : "1");
    } catch {
      return; // Storage blocked: nothing to remember the choice in.
    }
    window.dispatchEvent(new Event(COLLAPSE_EVENT));
  };
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onPopState = () => setOpen(false);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // A drawer left open while the viewport grows into the fixed sidebar must not keep body scroll locked.
  useEffect(() => {
    const media = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => {
      if (media.matches) setOpen(false);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (search && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(false);
        setSearchOpen(true);
      }
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [search]);

  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const close = () => setOpen(false);
  const controls: Controls = {
    open,
    openMenu: () => setOpen(true),
    openSearch: () => setSearchOpen(true),
    close,
  };

  return (
    <div
      className={cn(
        "min-h-dvh lg:grid lg:transition-[grid-template-columns] lg:duration-200",
        railed ? "lg:grid-cols-[72px_minmax(0,1fr)]" : "lg:grid-cols-[272px_minmax(0,1fr)]",
      )}
    >
      <aside
        id={sidebarId}
        aria-label={label}
        className={cn(
          "fixed inset-y-0 start-0 z-[70] flex w-[min(320px,86vw)] flex-col border-e border-line bg-surface-alt transition-transform duration-200 ease-out",
          "lg:sticky lg:inset-auto lg:top-0 lg:z-30 lg:h-dvh lg:w-auto lg:translate-x-0 lg:visible",
          open ? "visible translate-x-0" : "invisible translate-x-full",
        )}
      >
        <div
          className={cn(
            "flex h-[var(--header-h)] shrink-0 items-center gap-2",
            railed ? "justify-center px-2" : "justify-between px-4",
          )}
        >
          {railed ? null : (
          <AppLink
            href={homeHref}
            onClick={close}
            aria-label={`ماستري أكاديمي — ${subtitle}`}
            className="flex min-w-0 items-center gap-2.5 no-underline"
          >
            {/* Logo and dashboard name on one line, the name as a small badge (BUG-051). */}
            <Image src="/brand/ma-mark-coral.svg" alt="" width={53} height={22} unoptimized className="shrink-0" />
            <span className="text-[17px] leading-none font-bold text-fg">ماستري</span>
            <span className="ma-tag ma-tag--soft shrink-0 whitespace-nowrap">{subtitle}</span>
          </AppLink>
          )}
          {collapsibleKey ? (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-controls={sidebarId}
              aria-expanded={!railed}
              aria-label={railed ? "توسيع القائمة الجانبية" : "طي القائمة الجانبية"}
              title={railed ? "توسيع القائمة الجانبية" : "طي القائمة الجانبية"}
              className="ma-btn ma-btn--bare ma-btn--icon size-10 shrink-0 max-lg:hidden"
            >
              {railed ? (
                <PanelRightOpen aria-hidden="true" className="size-5 fill-none" />
              ) : (
                <PanelRightClose aria-hidden="true" className="size-5 fill-none" />
              )}
            </button>
          ) : null}
          <button
            ref={closeRef}
            type="button"
            onClick={close}
            aria-label="إغلاق القائمة"
            className="ma-btn ma-btn--bare ma-btn--icon size-10 lg:hidden"
          >
            <X aria-hidden="true" className="size-5 fill-none" />
          </button>
        </div>

        {search && sidebarSearch ? (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => { setOpen(false); setSearchOpen(true); }}
            title={railed ? "ابحث أو انتقل" : undefined}
            className={cn(
              "mx-3 mb-2 flex min-h-[42px] items-center gap-2.5 rounded-ctl border border-line bg-surface text-sm text-fg-muted no-underline hover:border-line-strong hover:text-fg",
              railed ? "justify-center px-0" : "px-3",
            )}
          >
            <Search aria-hidden="true" className="size-4 shrink-0 fill-none" />
            {/* Ctrl/⌘ K still opens it; the hint is gone (BUG-050). */}
            <span className={railed ? "sr-only" : "min-w-0 flex-1 truncate"}>ابحث أو انتقل</span>
          </button>
        ) : null}

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-4">
          {nav(close, railed)}
          {drawerExtra ? (
            <div className="mt-4 border-t border-line pt-4 sm:hidden" onClickCapture={close}>
              {drawerExtra}
            </div>
          ) : null}
        </div>

        <div className={cn("shrink-0 border-t border-line p-3", railed && "hidden")}>
          {footer ? <div onClickCapture={close}>{footer}</div> : null}
          <div className={cn("flex items-center justify-between px-1 lg:hidden", footer && "mt-3 border-t border-line pt-2")}>
            <span className="text-xs text-fg-muted">المظهر</span>
            <ThemeToggle />
          </div>
        </div>
      </aside>

      {open ? (
        <button
          type="button"
          aria-label="إغلاق القائمة"
          onClick={close}
          className="fixed inset-0 z-[60] cursor-default border-0 bg-black/55 lg:hidden"
        />
      ) : null}

      {search && searchOpen ? search(() => setSearchOpen(false)) : null}

      <div className="flex min-w-0 flex-col">
        {topbar(controls)}
        <main id="main" tabIndex={-1} className="flex-1 px-[clamp(16px,2vw,32px)] py-6 outline-none lg:py-8">
          {children}
        </main>
      </div>
      {overlay}
    </div>
  );
}
