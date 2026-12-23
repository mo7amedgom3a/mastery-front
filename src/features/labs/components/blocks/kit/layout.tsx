"use client";

import {
  BarChart3,
  Calendar,
  ChevronDown,
  FileText,
  Folder,
  Globe,
  KanbanSquare,
  Landmark,
  Mail,
  MessageCircle,
  Phone,
  Square,
  type LucideIcon,
} from "lucide-react";
import { useId, useState } from "react";

import { ScrollArrows } from "@/components/ui/scroll-arrows";
import { cn } from "@/lib/cn";

import type { LiveBlock } from "../../../api";
import { TONE_CLASS, useKit } from "./runtime";

const APP_ICONS: Record<string, LucideIcon> = {
  none: Square,
  mail: Mail,
  chat: MessageCircle,
  crm: KanbanSquare,
  docs: FileText,
  bank: Landmark,
  calendar: Calendar,
  browser: Globe,
  dashboard: BarChart3,
  phone: Phone,
  folder: Folder,
};

const GAP = { sm: "gap-3", md: "gap-5", lg: "gap-8" } as const;

export function ColumnsBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const children = (block.children ?? []).filter((child) => !child.admin_only && kit.visible(child.visible_when));
  const ratios = ((block.props.ratios as number[] | undefined) ?? []).slice(0, children.length);
  const template = children.map((_, index) => `${Math.max(1, ratios[index] ?? 1)}fr`).join(" ");
  const stack = block.props.stack_on_mobile !== false;
  return (
    <div
      className={cn("grid", GAP[(block.props.gap as keyof typeof GAP) ?? "md"] ?? GAP.md, stack ? "grid-cols-1 lg:[grid-template-columns:var(--cols)]" : "[grid-template-columns:var(--cols)]")}
      style={{ "--cols": template || "1fr" } as React.CSSProperties}
    >
      {children.map((child) => (
        <div key={child.id} className="min-w-0">
          {kit.renderBlocks([child])}
        </div>
      ))}
    </div>
  );
}

export function PanelBlock({ block, bare = false }: { block: LiveBlock; bare?: boolean }) {
  const kit = useKit();
  const props = block.props;
  const [open, setOpen] = useState(!props.collapsed);
  const Icon = APP_ICONS[String(props.app ?? "none")] ?? Square;
  const title = kit.text(props.title);
  const badge = kit.text(props.badge);
  const body = <div className="flex flex-col gap-4">{kit.renderBlocks(block.children ?? [])}</div>;
  if (bare) return body;
  return (
    <section className={cn("rounded-panel border p-4 text-fg", TONE_CLASS[String(props.tone ?? "neutral")] ?? TONE_CLASS.neutral)}>
      {title ? (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="mb-3 flex w-full items-center gap-2 border-0 bg-transparent p-0 text-start text-fg"
        >
          {props.app && props.app !== "none" ? <Icon aria-hidden className="size-4 text-fg-muted" /> : null}
          <strong className="flex-1 text-sm">{title}</strong>
          {badge ? <span className="rounded-full bg-accent px-2 text-xs leading-5 text-white">{badge}</span> : null}
          <ChevronDown aria-hidden className={cn("size-4 text-fg-muted transition-transform", open ? "" : "-rotate-90 rtl:rotate-90")} />
        </button>
      ) : null}
      {open ? body : null}
    </section>
  );
}

/** Tabs, a desk of apps (icon rail + window) or an accordion; every child is a `panel`. */
export function TabsBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const id = useId();
  const panels = (block.children ?? []).filter((child) => !child.admin_only && kit.visible(child.visible_when));
  const style = String(block.props.style ?? "tabs");
  const fallback = panels.find((panel) => panel.id === block.props.default_tab)?.id ?? panels[0]?.id ?? "";
  const [active, setActive] = useState(fallback);
  const current = panels.find((panel) => panel.id === active) ?? panels[0];
  if (!panels.length) return null;

  if (style === "accordion") {
    return <div className="flex flex-col gap-3">{panels.map((panel) => <PanelBlock key={panel.id} block={{ ...panel, props: { ...panel.props, collapsed: panel.id !== fallback } }} />)}</div>;
  }

  const tabs = panels.map((panel) => {
    const Icon = APP_ICONS[String(panel.props.app ?? "none")] ?? Square;
    const badge = kit.text(panel.props.badge);
    const selected = panel.id === current?.id;
    return (
      <button
        key={panel.id}
        type="button"
        role="tab"
        id={`${id}-${panel.id}`}
        aria-selected={selected}
        aria-controls={`${id}-${panel.id}-panel`}
        onClick={() => setActive(panel.id)}
        className={cn(
          "relative flex items-center gap-2 rounded-photo border px-3 py-2 text-sm text-fg transition-colors",
          style === "apps" ? "flex-col justify-center text-xs lg:w-full" : "",
          selected ? "border-accent bg-accent/10 font-semibold" : "border-transparent hover:border-line",
        )}
      >
        {style === "apps" || panel.props.app ? <Icon aria-hidden className={style === "apps" ? "size-5" : "size-4"} /> : null}
        <span>{kit.text(panel.props.title) || panel.id}</span>
        {badge ? <span className="absolute -top-1 end-1 rounded-full bg-accent px-1.5 text-[10px] leading-4 text-white">{badge}</span> : null}
      </button>
    );
  });

  return (
    <div className={cn("rounded-panel border border-line bg-surface text-fg", style === "apps" ? "grid lg:grid-cols-[96px_1fr]" : "")}>
      <ScrollArrows className={cn("border-b border-line", style === "apps" && "lg:border-e lg:border-b-0")}>
        <div role="tablist" className={cn("flex gap-1 overflow-x-auto p-2", style === "apps" && "lg:flex-col")}>
          {tabs}
        </div>
      </ScrollArrows>
      {current ? (
        <div role="tabpanel" id={`${id}-${current.id}-panel`} aria-labelledby={`${id}-${current.id}`} className="min-w-0 p-4">
          <PanelBlock block={current} bare />
        </div>
      ) : null}
    </div>
  );
}
